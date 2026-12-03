/**
 * Retired WordPress URLs that have no page in the new site.
 *
 * Hotels (`st_hotel`, `hotel_room`) are 410 because this site has no hotel
 * directory — do not send them at the rental or tour indexes. Author archives,
 * the old staging host path, Elementor utility templates, WordPress core
 * endpoints, and old `/upload` media are the same: nothing to redirect to.
 * `st_rental` is intentionally NOT here; it folds into the rental catalogue
 * in next.config.mjs, the same way `st_activity` / `st_tour` fold into /tours.
 */

const EXACT = new Set([
  "/stagingsite",
  "/checkout-modal",
  "/function-wishlist",
  "/footer",
  "/home-page",
  "/motogp2019",
  "/wp-login.php",
  "/xmlrpc.php",
]);

const PREFIXES = [
  "/st_hotel",
  "/en/st_hotel",
  "/hotel_room",
  "/en/hotel_room",
  "/author",
  "/en/author",
  "/wp-json",
  "/wp-includes",
  "/wp-content",
  "/wp-admin",
  // Old WordPress uploads. Nothing in the current site links under /upload.
  "/upload",
];

/** Pathname with one trailing slash removed, so `/foo/` and `/foo` share a decision. */
export function stripTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) return pathname.replace(/\/+$/, "");
  return pathname;
}

export function isRetiredPath(pathname: string): boolean {
  const path = stripTrailingSlash(pathname);
  if (EXACT.has(path) || path.endsWith(".m3u8")) return true;
  return PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
