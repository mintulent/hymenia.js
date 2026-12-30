export class HymeniaError extends Error {
  constructor(status, data) {
    super(data?.error ?? `HTTP ${status}`);
    this.name = "HymeniaError";
    this.status = status;
    this.code = data?.code;
  }
}

export async function request(url, { method = "GET", body, headers = {}, timeout = 15000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method,
      headers: body ? { ...headers, "Content-Type": "application/json" } : headers,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });

    if (response.status === 429 && attempt < 2) {
      const seconds = Number(response.headers.get("retry-after")) || 2 ** attempt;
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
      continue;
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) throw new HymeniaError(response.status, data);
    return data;
  }
}
