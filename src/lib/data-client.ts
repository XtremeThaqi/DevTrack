export async function dataRequest<T>(resource: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown, params?: Record<string, string>): Promise<T> {
  const query = new URLSearchParams(params);
  return apiRequest<T>(`/api/data/${resource}${query.size ? `?${query}` : ""}`, method, body);
}

// Any DevTrack API route that answers { data } or { error }.
export async function apiRequest<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method, headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
  });
  let result: { data?: T; error?: string };
  try { result = await response.json(); } catch { throw new Error("The server returned an unreadable response."); }
  if (!response.ok) throw new Error(result.error ?? "The request failed.");
  return result.data as T;
}

export async function listAll<T>(resource: string, params: Record<string, string> = {}): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const page = await dataRequest<T[]>(resource, "GET", undefined, { ...params, offset: String(offset) });
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}
