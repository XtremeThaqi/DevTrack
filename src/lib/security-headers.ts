// Response security headers.
//
// The Content-Security-Policy is built per request in src/proxy.ts, with a
// fresh nonce. Next.js reads the nonce from the request's CSP header and puts
// it on its own scripts, so no script runs without it: 'strict-dynamic' lets
// those scripts load the app's chunks, and nothing else can run, injected
// markup included. The browser talks only to this origin: Supabase and the
// GitHub API are called by the server, never from the page, so connect-src
// stays 'self'.
//
// Style attributes are allowed ('unsafe-inline' in style-src-attr only):
// React, Recharts and Framer Motion set inline style attributes, which a
// nonce cannot cover. Style elements still need the nonce or 'self'.

export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

export function contentSecurityPolicy(
  nonce: string,
  { dev = false, https = false }: { dev?: boolean; https?: boolean } = {},
): string {
  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    // 'unsafe-eval' only in development, where React uses eval for debugging.
    ["script-src", "'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])],
    // The development overlay injects style elements without the nonce; a
    // nonce would make browsers ignore 'unsafe-inline', so dev omits it.
    ["style-src", "'self'", dev ? "'unsafe-inline'" : `'nonce-${nonce}'`],
    ["style-src-attr", "'unsafe-inline'"],
    ["img-src", "'self'", "data:", "blob:"],
    ["font-src", "'self'"],
    // Development also needs the hot-reload websocket.
    ["connect-src", "'self'", ...(dev ? ["ws:", "wss:"] : [])],
    ["frame-src", "'none'"],
    ["object-src", "'none'"],
    ["base-uri", "'none'"],
    ["form-action", "'self'"],
    ["frame-ancestors", "'none'"],
  ];
  if (https) directives.push(["upgrade-insecure-requests"]);
  return directives.map((parts) => parts.join(" ")).join("; ");
}

// Static headers for every response, set in next.config.ts.
export const staticSecurityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];
