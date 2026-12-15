import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig, isSupabaseConfigured } from "@/lib/supabase/config";
import { contentSecurityPolicy, createNonce } from "@/lib/security-headers";

const publicPaths = ["/login", "/auth/callback"];

export async function proxy(request: NextRequest) {
  // A fresh nonce per request. Next.js reads it from the request's CSP header
  // and adds it to its scripts; the browser gets the same policy.
  const csp = contentSecurityPolicy(createNonce(), {
    dev: process.env.NODE_ENV === "development",
    https: request.nextUrl.protocol === "https:",
  });
  request.headers.set("content-security-policy", csp);
  const secure = (response: NextResponse) => {
    response.headers.set("Content-Security-Policy", csp);
    return response;
  };
  if (!isSupabaseConfigured()) return secure(NextResponse.next({ request }));
  const { url, key } = getSupabasePublicConfig();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headersToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headersToSet ?? {}).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;
  const isPublic = publicPaths.some((publicPath) => path === publicPath || path.startsWith(`${publicPath}/`));
  const isApi = path.startsWith("/api/");
  if (!claims && !isPublic && !isApi) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.set("next", path);
    return secure(NextResponse.redirect(login));
  }
  if (claims && path === "/login") {
    const home = request.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    return secure(NextResponse.redirect(home));
  }
  return secure(response);
}

// Every page and API route, so each response gets the CSP. Only Next.js build
// assets are skipped; the app serves no other static files.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
