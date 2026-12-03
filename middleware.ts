import { NextResponse, type NextRequest } from "next/server";
import { isRetiredPath, stripTrailingSlash } from "@/lib/gone";

/**
 * Runs after next.config.mjs redirects. Those already match an optional
 * trailing slash (Next adds that to non-internal redirect regexes) and, because
 * `skipTrailingSlashRedirect` is set, they are not pre-empted by the built-in
 * slash strip. Anything that is not one of those redirects lands here:
 * retired WordPress paths return 410 (including the slash variant, so Google
 * does not see 308-then-404), and every other trailing slash is one hop to
 * the slash-free URL.
 *
 * `/wp-login.php`, `/wp-json`, `/wp-content` and `/wp-includes` are also denied
 * with 403 by Vercel's platform firewall (`x-vercel-mitigated: deny`) before
 * this middleware runs. A project firewall bypass is required for those
 * no-slash paths to reach this 410. The slash variants are not denied today
 * and are handled here.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isRetiredPath(pathname)) {
    return new NextResponse("Gone\n", {
      status: 410,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "x-robots-tag": "noindex",
        "cache-control": "public, max-age=86400",
      },
    });
  }

  if (pathname.length > 1 && pathname.endsWith("/")) {
    // Use the standard URL, not nextUrl. NextURL remembers that this request
    // had a trailing slash and writes it back onto the Location, which loops.
    const url = new URL(request.url);
    url.pathname = stripTrailingSlash(url.pathname);
    return NextResponse.redirect(url, 308);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
