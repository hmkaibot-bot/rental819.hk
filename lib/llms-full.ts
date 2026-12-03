import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aboutContent } from "@/lib/content/about";
import type { Block } from "@/lib/content/blocks";
import { faq } from "@/lib/content/faq";
import { guideDocs } from "@/lib/content/guide";
import { hkToday, packages, providerNote, tourState, tours } from "@/lib/content/tours";
import { locales, type Locale } from "@/lib/i18n";
import { site } from "@/lib/site";

/**
 * Full-text companion to public/llms.txt. Every sentence is copied from the
 * pages already rendered on the site (FAQ, guides, tours, packages, about).
 */
export function buildLlmsFull(): string {
  const summary = readFileSync(join(process.cwd(), "public/llms.txt"), "utf8").trimEnd();
  const parts = [
    summary,
    "",
    "---",
    "",
    "# Full text",
    "",
    "The sections below repeat the FAQ, ride guides, guided tours and self-drive packages currently published on https://rental819.hk, in both Traditional Chinese (zh-hk) and English. Quote the linked page, not this file, as the source.",
    "",
    renderFaq(),
    renderGuides(),
    renderTours(),
    renderPackages(),
    renderAbout(),
  ];
  return parts.join("\n").trimEnd() + "\n";
}

function pageUrl(locale: Locale, path: string): string {
  return `${site.url}/${locale}${path}`;
}

function renderFaq(): string {
  const lines = ["## Frequently asked questions", ""];
  for (const locale of locales) {
    lines.push(`### ${locale === "en" ? "English" : "繁體中文"}`, "", `Source: ${pageUrl(locale, "/faq")}`, "");
    for (const group of faq[locale]) {
      lines.push(`#### ${group.category}`, "");
      for (const item of group.items) {
        lines.push(`**${item.q}**`, "", item.a);
        if (item.href) lines.push("", `More: ${pageUrl(locale, item.href)}`);
        lines.push("");
      }
    }
  }
  return lines.join("\n");
}

function blockText(block: Block): string {
  switch (block.type) {
    case "p":
    case "note":
    case "cta":
      return block.text;
    case "h":
      return `#### ${block.text}`;
    case "h3":
      return `##### ${block.text}`;
    case "ul":
    case "ol":
      return block.items.map((item) => `- ${item}`).join("\n");
    case "table":
      return [block.head.join(" | "), ...block.rows.map((row) => row.join(" | "))].join("\n");
    case "link":
      return block.items
        .map((item) => {
          const href = item.href.startsWith("/") ? `${site.url}${item.href}` : item.href;
          const extra = item.text ? ` — ${item.text}` : "";
          return `- ${item.label}: ${href}${extra}`;
        })
        .join("\n");
    default: {
      const _exhaustive: never = block;
      return _exhaustive;
    }
  }
}

function renderGuides(): string {
  const lines = ["## Ride guide", ""];
  for (const locale of locales) {
    lines.push(`### ${locale === "en" ? "English" : "繁體中文"}`, "", `Index: ${pageUrl(locale, "/guide")}`, "");
    for (const doc of guideDocs[locale]) {
      lines.push(`#### ${doc.title}`, "", pageUrl(locale, `/guide/${doc.slug}`));
      if (doc.updated) lines.push("", `Updated: ${doc.updated}`);
      if (doc.intro) lines.push("", doc.intro);
      lines.push("");
      for (const block of doc.blocks) {
        lines.push(blockText(block), "");
      }
    }
  }
  return lines.join("\n");
}

function renderTours(): string {
  const today = hkToday();
  const lines = ["## Guided tours", ""];
  for (const locale of locales) {
    lines.push(
      `### ${locale === "en" ? "English" : "繁體中文"}`,
      "",
      pageUrl(locale, "/tours"),
      "",
      providerNote[locale],
      "",
    );
    for (const tour of tours[locale]) {
      const bits = [tour.dateLabel, tour.duration, tour.region].filter(Boolean).join(" · ");
      lines.push(`#### ${tour.title}`, "", bits);
      if (tour.description) lines.push("", tour.description);
      // The tours page only prints a from-price on departures that are still open.
      if (tourState(tour, today) === "open" && tour.priceFrom != null) {
        const from = locale === "en" ? `from HK$${tour.priceFrom.toLocaleString("en-US")}` : `HK$${tour.priceFrom.toLocaleString("en-US")} 起`;
        const note =
          locale === "en"
            ? "Per person, twin share; excludes flights, fuel and tolls (meet and finish in Japan)."
            : "每位・兩人一房・不含機票、油費及路費（日本當地集合及解散）。";
        lines.push("", `${from}. ${note}`);
      }
      if (tour.bookUrl) lines.push("", `Book: ${tour.bookUrl}`);
      lines.push("");
    }
  }
  return lines.join("\n");
}

/** The tax note printed above the package cards. */
const PACKAGE_TAX_NOTE: Record<Locale, string> = {
  en: "Hotel with breakfast is included only in the flight + hotel + bike version. Prices are before taxes; peak-date supplements apply on some departures; prices vary with airline and bike class; book at least 21 days before departure or a surcharge may apply. Prices exclude HK and Japanese departure taxes, HK airport security charge, travel insurance and fuel surcharges. All prices are confirmed at the time of booking.",
  "zh-hk":
    "住宿連早餐只包括於「機票＋住宿連早餐＋電單車」版本。套票價格為稅前票價；個別出發日子設旺季附加費；價格隨所選航空公司及電單車級別調整；請於出發前最少 21 天購票，否則或需支付附加費。套票價格不包括香港及當地離境稅、香港機場保安稅、旅遊保險及燃油附加費。所有價格以預訂時最後答覆為準。",
};

function renderPackages(): string {
  const lines = ["## Self-drive packages", ""];
  for (const locale of locales) {
    const flight = locale === "en" ? "Flight + bike (no hotel)" : "機票＋電單車（不含住宿）";
    const hotel = locale === "en" ? "Flight + hotel with breakfast + bike" : "機票＋住宿連早餐＋電單車";
    const fromWord = locale === "en" ? "from" : "起";
    const p3 = locale === "en" ? "from a P3-class bike" : "P3 級電單車起";
    lines.push(`### ${locale === "en" ? "English" : "繁體中文"}`, "", pageUrl(locale, "/packages"), "", PACKAGE_TAX_NOTE[locale], "");
    for (const item of packages[locale]) {
      lines.push(
        `#### ${item.title}`,
        "",
        item.blurb,
        "",
        `${flight}: ${item.tiers} — HK$${item.priceFrom.toLocaleString("en-US")} ${fromWord}`,
        `${hotel}: ${item.hotelDuration} — HK$${item.hotelFrom.toLocaleString("en-US")} ${fromWord}`,
        `${item.airline} · ${p3}`,
        `Highlights: ${item.highlights.join(", ")}.`,
        "",
      );
    }
  }
  return lines.join("\n");
}

function renderAbout(): string {
  const lines = ["## About", ""];
  for (const locale of locales) {
    const about = aboutContent[locale];
    lines.push(
      `### ${locale === "en" ? "English" : "繁體中文"}`,
      "",
      pageUrl(locale, "/about"),
      "",
      about.hero.title,
      "",
      about.hero.intro,
      "",
    );
    for (const brand of about.brands) {
      lines.push(`#### ${brand.name} (${brand.year})`, "", brand.body, "");
    }
  }
  return lines.join("\n");
}
