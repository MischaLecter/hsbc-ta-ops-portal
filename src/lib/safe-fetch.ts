export interface SafeResponse<T> {
  status: number;
  data: T;
  ok: boolean;
  unavailable: boolean;
}

function isUnavailable(status: number, parsed: boolean): boolean {
  return status === 502 || status === 503 || status === 504 || status === 0 || !parsed;
}

export async function safeFetch<T>(path: string, init?: RequestInit): Promise<SafeResponse<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
    const text = await response.text();
    let data = {} as T;
    let parsed = false;
    if (text.trim()) {
      try {
        data = JSON.parse(text) as T;
        parsed = true;
      } catch {
        parsed = false;
      }
    }
    const unavailable = isUnavailable(response.status, parsed) || (response.status >= 500 && !response.ok);
    return {
      status: response.status,
      data,
      ok: response.ok && parsed,
      unavailable,
    };
  } catch {
    return { status: 0, data: {} as T, ok: false, unavailable: true };
  }
}
