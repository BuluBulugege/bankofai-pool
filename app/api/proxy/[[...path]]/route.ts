import { NextRequest, NextResponse } from "next/server";
import { quotaService } from "@/lib/services/QuotaService";
import { API_BASE } from "@/lib/constants";

/**
 * POST /api/proxy — 代理转发，支持 streaming
 *
 * baseUrl 为空或 "auto" → 自动从号池分配 key，直接调 BankOfAI API
 * stream=true → SSE 流式响应
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      format = "openai",
      model,
      messages,
      max_tokens = 2048,
      stream = false,
      baseUrl = "",
      masterKey = "",
    } = body;

    let url: string;
    let headers: Record<string, string>;
    let payloadObj: Record<string, unknown>;

    const useDirect = !baseUrl || baseUrl === "auto";
    let accountId: string | undefined;

    if (useDirect) {
      const allocated = await quotaService.allocateKey();
      if (!allocated) {
        return NextResponse.json(
          { error: { message: "No available keys in pool" } },
          { status: 503 }
        );
      }
      accountId = allocated.accountId;
      url = `${API_BASE}/chat/completions`;
      headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${allocated.apiKey}`,
      };
      payloadObj = { model, messages, max_tokens, stream };
    } else if (format === "anthropic") {
      url = `${baseUrl}/v1/messages`;
      headers = {
        "Content-Type": "application/json",
        "x-api-key": masterKey,
        "anthropic-version": "2023-06-01",
      };
      payloadObj = { model, messages, max_tokens, stream };
    } else {
      url = `${baseUrl}/v1/chat/completions`;
      headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${masterKey}`,
      };
      payloadObj = { model, messages, max_tokens, stream };
    }

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(payloadObj),
    });

    // Streaming: 直接透传 SSE 流
    if (stream && res.ok && res.body) {
      return new Response(res.body as ReadableStream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    }

    const data = await res.json();

    // 直接模式下检查额度
    if (useDirect && accountId) {
      if (
        res.status === 402 ||
        data.error?.message?.includes?.("insufficient") ||
        data.error?.message?.includes?.("quota")
      ) {
        await quotaService.checkAndRetireIfDepleted(accountId, 0);
      }
    }

    if (!res.ok) {
      return NextResponse.json(data, { status: res.status });
    }

    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json(
      { error: { message: error instanceof Error ? error.message : "Proxy failed" } },
      { status: 502 }
    );
  }
}
