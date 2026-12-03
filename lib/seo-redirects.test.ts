import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import nextConfig from "../next.config.mjs";
import { isRetiredPath } from "./gone.ts";

const rules = await nextConfig.redirects();
const bySource = new Map(rules.map((rule) => [rule.source, rule.destination]));

function dest(source: string): string | undefined {
  return bySource.get(source);
}

function read(relative: string): string {
  return readFileSync(new URL(relative, import.meta.url), "utf8");
}

test("skipTrailingSlashRedirect so a legacy slash is not a separate hop", () => {
  assert.equal(nextConfig.skipTrailingSlashRedirect, true);
});

test("every sitemap path without a locale redirects to zh-hk", () => {
  const sitemap = read("../app/sitemap.ts");
  const block = sitemap.match(/export const staticPaths = \[([\s\S]*?)\];/);
  assert.ok(block, "staticPaths should be exported from the sitemap");
  const paths = [...block[1].matchAll(/"([^"]*)"/g)].map((match) => match[1]);
  assert.ok(paths.includes("/rental"));
  for (const path of paths) {
    const source = path === "" ? "/" : path;
    assert.equal(dest(source), `/zh-hk${path}`, source);
  }
});

test("every guide slug without a locale redirects to zh-hk", () => {
  const slugs = [...new Set([...read("./content/guide.ts").matchAll(/slug: "([^"]+)"/g)].map((match) => match[1]))];
  assert.ok(slugs.includes("fees"));
  for (const slug of slugs) {
    assert.equal(dest(`/guide/${slug}`), `/zh-hk/guide/${slug}`, slug);
  }
});

test("legacy examples land on the live page in the redirect table", () => {
  assert.equal(dest("/about"), "/zh-hk/about");
  assert.equal(dest("/packages"), "/zh-hk/packages");
  assert.equal(dest("/guide/route"), "/zh-hk/guide/route");
  assert.equal(dest("/request-for-a-car-rental-reservation"), "/en/booking");
  assert.equal(dest("/en/rent-and-fees"), "/en/guide/fees");
  assert.equal(dest("/en/how-is-the-budget-calculated"), "/en/guide/budget");
  assert.equal(dest("/en/how-is-the-route-planned"), "/en/guide/route");
  assert.equal(dest("/en/motorcycle-rental"), "/en/rental");
  assert.equal(dest("/self-driving-group"), "/en/tours");
  assert.equal(dest("/self-driving-group/page/:page"), "/en/tours");
  assert.equal(dest("/en/self-driving-group/page/:page"), "/en/tours");
  assert.equal(dest("/st_activity/:slug*"), "/zh-hk/tours");
  assert.equal(dest("/en/st_activity/:slug*"), "/en/tours");
  assert.equal(dest("/st_rental/:slug*"), "/zh-hk/rental");
  assert.equal(dest("/en/st_rental/:slug*"), "/en/rental");
  assert.equal(dest("/%E8%87%AA%E9%A7%95%E5%9C%98"), "/zh-hk/tours");
  assert.equal(dest("/%E8%87%AA%E9%A7%95%E5%9C%98/page/:page"), "/zh-hk/tours");
});

test("retired paths are not redirected at a missing page", () => {
  for (const source of [
    "/st_hotel/:slug*",
    "/en/st_hotel/:slug*",
    "/hotel_room/:path*",
    "/author/admin",
    "/en/author/admin",
    "/stagingsite",
    "/motogp2019",
    "/wp-json",
    "/checkout-modal",
    "/upload/:file*",
  ]) {
    assert.equal(bySource.has(source), false, source);
  }
});

test("retired paths are 410 with or without a trailing slash", () => {
  for (const path of [
    "/st_hotel/parian-holiday-villas",
    "/st_hotel/parian-holiday-villas/",
    "/en/st_hotel/page/2",
    "/hotel_room/page/7/",
    "/en/hotel_room/page/2",
    "/author/admin",
    "/author/admin/page/3/",
    "/en/author/admin",
    "/stagingsite/",
    "/checkout-modal/",
    "/function-wishlist",
    "/footer/",
    "/home-page",
    "/motogp2019",
    "/wp-json",
    "/wp-json/",
    "/wp-json/elementskit/v1",
    "/wp-includes/js/mediaelement/",
    "/wp-content",
    "/wp-content/*",
    "/wp-login.php",
    "/xmlrpc.php",
    "/upload/25730322083.m3u8",
  ]) {
    assert.equal(isRetiredPath(path), true, path);
  }
  for (const path of ["/zh-hk/rental", "/en/tours", "/about", "/st_rental/duplex-house", "/uploads", "/footer-note"]) {
    assert.equal(isRetiredPath(path), false, path);
  }
});

test("llms.txt points at the full-text companion", () => {
  const llms = read("../public/llms.txt");
  assert.match(llms, /https:\/\/rental819\.hk\/llms-full\.txt/);
});
