# BankOfAI Pool Manager

> **Auto-registration of BankOfAI accounts + LiteLLM proxy for unified API access**

A self-hosted pool manager that automates BankOfAI account registration, manages API key rotation, and exposes a unified LLM API through LiteLLM proxy. Supports OpenAI, Anthropic, and Gemini-native request formats.

## Status

> [!CAUTION]
> **Auto-registration is currently broken.** As of April 2026, BankOfAI added a new anti-abuse rule on their `claimSignupBonus` endpoint:
>
> ```
> "Your EVM addresses do not hold any native tokens.
>  Please ensure you have a non-zero balance on at least
>  one of these chains: BNB, ETH, POL."
> ```
>
> Newly generated wallets can no longer claim the signup bonus without holding native tokens on at least one supported chain. The registration pipeline (CSRF -> Login -> Claim -> CreateApiKey) still works, but **Claim will be rejected** for empty wallets.
>
> The pool manager and LiteLLM proxy remain fully functional for **existing accounts**.

## Architecture

```
Client Request
     |
     v
+------------------+
|    LiteLLM        |  <-- Unified API (OpenAI / Anthropic / Gemini format)
|    (port 4000)    |
+------------------+
     |
     v
+------------------+
|  Pool Manager     |  <-- Key rotation, quota tracking, auto-registration
|  (Next.js :3999)  |
+------------------+
     |
     v
+------------------+
|  BankOfAI API     |  <-- Upstream LLM provider
+------------------+
```

### Components

| Component | Description |
|-----------|-------------|
| **Pool Manager** (Next.js) | Web dashboard + API for account management, key allocation, quota monitoring, auto-fill worker |
| **LiteLLM** | OpenAI-compatible proxy that routes requests through pooled API keys |
| **AutoFill Worker** | Automated BankOfAI account registration pipeline (currently broken, see Status) |
| **Quota Service** | Periodic balance checking, auto-depletion of exhausted keys |

### Registration Pipeline (AutoFill)

```
1. Fetch proxy IPs (SOCKS5/HTTP rotating)
2. Generate ETH wallet (ethers.js)
3. Get CSRF token from BankOfAI
4. Login via /api/auth/callback/metamask
5. Claim signup bonus (100k credits)  <-- BLOCKED by new anti-abuse rule
6. Create API key via tRPC
7. Save to SQLite (Prisma)
```

### Supported Proxy Providers

- **Kookeey** (SOCKS5 rotating `r=0`, sticky `r=-1`)
- **Siyetian** (HTTP rotating)
- **CloudBypass** (session-based sticky IP)
- Any HTTP/SOCKS5 proxy in `host:port:user:pass` format

## Quick Start

### Prerequisites

- Node.js >= 22 (24+ recommended for native SOCKS5 fetch support)
- Python 3.8+ (for LiteLLM)

### 1. Install dependencies

```bash
npm install
pip install litellm
```

### 2. Configure environment

```bash
cp .env.example .env.local
# Edit .env.local with your values
```

### 3. Initialize database

```bash
npx prisma migrate deploy
```

### 4. Start services

```bash
# Pool Manager (port 3999)
npm start -- --port 3999

# LiteLLM Proxy (port 4000)
litellm --config litellm/config.yaml --port 4000
```

Or with pm2:

```bash
pm2 start npm --name pool-manager -- start -- --port 3999
pm2 start litellm --name litellm -- --config litellm/config.yaml --port 4000
```

## API Endpoints

### Pool Manager (port 3999)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/alloc` | GET | Allocate an active API key from the pool |
| `/api/pool-stats` | GET | Pool statistics (total, active, depleted) |
| `/api/accounts` | GET/POST | List or bulk-import accounts |
| `/api/accounts/register` | POST | Register a single account |
| `/api/autofill/start` | POST | Start auto-registration worker |
| `/api/autofill/stop` | POST | Stop auto-registration worker |
| `/api/autofill/stats` | GET | Worker statistics and error breakdown |
| `/api/settings` | GET/PUT | Runtime settings (concurrency, proxy URL, etc.) |
| `/api/quota/check` | POST | Check and update account balances |
| `/api/proxy/[...path]` | ALL | Reverse proxy to BankOfAI API with key injection |
| `/api/gemini/[...path]` | POST | Gemini-native format proxy (generateContent / streamGenerateContent) |

### LiteLLM Proxy (port 4000)

Standard OpenAI-compatible API:

```bash
curl http://localhost:4000/v1/chat/completions \
  -H "Authorization: Bearer $LITELLM_MASTER_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "gemini-3.1-pro",
    "messages": [{"role": "user", "content": "Hello!"}],
    "max_tokens": 100
  }'
```

## Configuration

### LiteLLM Models (`litellm/config.yaml`)

Pre-configured models:
- `glm-5` (ZhipuAI)
- `gpt-5.4` (OpenAI)
- `gemini-3.1-pro` (Google)
- `gemini-3-flash` (Google)

Add your own API keys via environment variables (`ZHIPUAI_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`).

### Runtime Settings

Configurable via the web dashboard or `/api/settings`:

| Setting | Default | Description |
|---------|---------|-------------|
| `registration_concurrency` | 3 | Parallel registration workers |
| `proxy_api_url` | — | Proxy provider API endpoint |
| `quota_check_interval` | 300 | Balance check interval (seconds) |
| `litellm_master_key` | — | LiteLLM authentication key |

## Database Schema

SQLite via Prisma:

```prisma
model Account {
  id            String   @id @default(cuid())
  address       String   @unique        // ETH wallet address
  privateKey    String                   // Wallet private key
  sessionCookie String                   // BankOfAI session
  apiKey        String   @unique         // BankOfAI API key
  credits       Int      @default(100000)
  status        AccountStatus @default(ACTIVE)  // ACTIVE | DEPLETED | DEAD
  // ...timestamps
}
```

## Tech Stack

- **Next.js 16** — Pool manager web app + API routes
- **Prisma** — SQLite ORM
- **LiteLLM** — Multi-provider LLM proxy
- **ethers.js** — Wallet generation and message signing
- **undici** — HTTP proxy support
- **socks-proxy-agent** — SOCKS5 proxy support

## License

MIT
