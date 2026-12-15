// Links built from saved records or GitHub responses. Only absolute http(s)
// URLs may become an href: javascript:, data:, vbscript:, blob: and relative
// or malformed values are refused, so a stored link can never run script or
// navigate inside DevTrack. The database and the API already accept only
// https:// links; this is the last check before the browser sees one.
export function safeExternalHref(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  // Control characters and whitespace are refused outright: browsers strip
  // some of them ("java\tscript:"), so they have no place in a stored link.
  if (/[\u0000- \u007f]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  return url.href;
}
