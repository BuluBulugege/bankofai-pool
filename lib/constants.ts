export const AES_KEY = process.env.AES_KEY ?? "";
export const BASE_URL = "https://chat.bankofai.io";
export const AUTH_URL = "https://chat.bankofai.io/api/auth";
export const TRPC_URL = "https://chat.bankofai.io/trpc/lambda";
export const API_BASE = "https://api.bankofai.io/v1";

export const POOL_SIZE = 200; // 只使用最新入库的200个参与分配

export const CLOUDBYPASS = {
  host: process.env.CLOUDBYPASS_HOST ?? "gw.cloudbypass.com",
  port: process.env.CLOUDBYPASS_PORT ?? "1288",
  user: process.env.CLOUDBYPASS_USER ?? "",
  pass: process.env.CLOUDBYPASS_PASS ?? "",
  get url() {
    return `http://${this.user}:${this.pass}@${this.host}:${this.port}`;
  },
  get enabled() {
    return !!(this.user && this.pass);
  },
};

export const DEFAULT_SETTINGS = {
  registration_concurrency: "3",
  proxy_fetch_count: "10",
  quota_check_interval: "300",
  auto_refresh_enabled: "true",
  proxy_api_url: process.env.PROXY_API_URL ?? "",
  litellm_master_key: process.env.LITELLM_MASTER_KEY ?? "sk-change-me",
} as const;
