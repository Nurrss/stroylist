"use client";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public data: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1] ?? "") : null;
}

async function ensureCsrf(): Promise<string> {
  let token = readCookie("csrf_token");
  if (!token) {
    await fetch("/api/auth/csrf", { credentials: "same-origin" });
    token = readCookie("csrf_token");
  }
  return token ?? "";
}

type Opts = { method?: string; json?: unknown; form?: FormData; signal?: AbortSignal; retry?: boolean };

let refreshing: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const r = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
        headers: { "x-csrf-token": await ensureCsrf() },
      });
      return r.ok;
    } finally {
      setTimeout(() => (refreshing = null), 0);
    }
  })();
  return refreshing;
}

export async function rawFetch(path: string, opts: Opts = {}): Promise<Response> {
  const method = opts.method ?? (opts.json !== undefined || opts.form ? "POST" : "GET");
  const headers: Record<string, string> = {};
  if (method !== "GET") headers["x-csrf-token"] = await ensureCsrf();
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.json);
  }
  const res = await fetch(path, { method, headers, body, credentials: "same-origin", signal: opts.signal });
  if (res.status === 401 && opts.retry !== false && !path.startsWith("/api/auth/")) {
    if (await tryRefresh()) return rawFetch(path, { ...opts, retry: false });
  }
  if (!res.ok) {
    let detail: { code?: string } & Record<string, unknown> = {};
    try {
      const j = await res.json();
      detail = typeof j.detail === "object" && j.detail ? j.detail : { code: String(j.detail ?? "error") };
    } catch {
      /* not json */
    }
    throw new ApiError(res.status, detail.code ?? `http_${res.status}`, detail);
  }
  return res;
}

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const res = await rawFetch(path, opts);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Downloads a file (Excel) through fetch so auth refresh + errors work the same way. */
export async function download(path: string, fallbackName = "file.xlsx"): Promise<void> {
  let res: Response;
  try {
    res = await rawFetch(path);
  } catch (e) {
    // shown by DownloadError in Providers
    window.dispatchEvent(new CustomEvent("download-error", { detail: e }));
    return;
  }
  const cd = res.headers.get("content-disposition") ?? "";
  const name = /filename="?([^"]+)"?/.exec(cd)?.[1] ?? fallbackName;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari may first ask to allow downloads; keep the blob alive until then
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
