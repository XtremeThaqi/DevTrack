export function safeInternalPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/";
  try {
    const url = new URL(value, "https://devtrack.invalid");
    return url.origin === "https://devtrack.invalid" ? `${url.pathname}${url.search}` : "/";
  } catch { return "/"; }
}
