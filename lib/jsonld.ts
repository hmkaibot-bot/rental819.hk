import { site } from "@/lib/site";
import { htmlLang, type Locale } from "@/lib/i18n";
import { aboutContent } from "@/lib/content/about";
import type { GuideDoc } from "@/lib/content/blocks";
import { providerNote, type Package, type Tour } from "@/lib/content/tours";
import type { RoadRegion } from "@/lib/content/roads";
import { RENT_TABLE } from "@/lib/content/prices";

/** Stable node ids so every page's graph points at one organization / one site. */
export const ORG_ID = `${site.url}/#organization`;
export const WEBSITE_ID = `${site.url}/#website`;

/**
 * Languages the Hong Kong team actually answers in — Traditional Chinese in
 * writing, Cantonese / Mandarin / English on the phone. Stated on /contact.
 */
const LANGUAGES = ["zh-Hant", "yue", "cmn", "en"] as const;

/** E.164 form of the WhatsApp / hotline number, for structured data only. */
const TEL = `+${site.phoneRaw}`;

/** The other names the brand is known by: the other locale's name, the domain and the og siteName. */
function alternateNames(isEn: boolean): string[] {
  return [isEn ? "RENTAL819 香港" : "RENTAL819 Hong Kong", "RENTAL819.HK", "RENTAL819 HK"];
}

/**
 * Organization structured data (site-wide).
 *
 * Deliberately *not* LocalBusiness yet: the walk-in address and opening hours
 * are pending owner confirmation, so LocalBusiness / a street address would be
 * unsubstantiated until then.
 * The corporate shape follows lib/content/about.ts — 頭盔王 (est. 2014) is the
 * parent group; Rental819 Japan is the principal we represent as the 指定香港
 * 及澳門區代理 since 2017, i.e. a brand we carry and a network we belong to,
 * not a parent company.
 */
export function organizationLd(locale: Locale): Record<string, unknown> {
  const isEn = locale === "en";
  const about = aboutContent[locale];
  const group = site.sisters[0]; // Helmet King 頭盔王

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORG_ID,
    name: isEn ? "RENTAL819 Hong Kong" : "RENTAL819 香港",
    alternateName: alternateNames(isEn),
    description: about.hero.intro,
    url: site.url,
    foundingDate: "2017",
    logo: {
      "@type": "ImageObject",
      url: `${site.url}/logo-lg.png`,
      width: 450,
      height: 285,
    },
    image: [`${site.url}/images/about/shop.jpg`, `${site.url}/opengraph-image`],
    telephone: TEL,
    email: site.email,
    address: {
      "@type": "PostalAddress",
      addressCountry: "HK",
      addressLocality: "Hong Kong",
    },
    areaServed: [
      { "@type": "Country", name: "Hong Kong" },
      { "@type": "Country", name: "Macau" },
    ],
    knowsLanguage: [...LANGUAGES],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer service",
      telephone: TEL,
      email: site.email,
      availableLanguage: [...LANGUAGES],
      url: site.whatsapp,
    },
    // The Japanese principal: a brand we carry and a network we belong to.
    brand: {
      "@type": "Organization",
      name: site.parent.name,
    },
    memberOf: {
      "@type": "Organization",
      name: site.parent.name,
    },
    parentOrganization: {
      "@type": "Organization",
      "@id": "https://www.helmetking.com/#organization",
      name: group.name,
      url: group.url,
      foundingDate: "2014",
    },
    // sameAs asserts *identity*, so it may only list this organization's own
    // profiles. rental819.com, 26adventure.com and the sister-brand sites all
    // belong to other legal entities — they are modelled above as brand /
    // memberOf / parentOrganization instead.
    sameAs: [site.social.facebook, site.social.instagram],
  };
}

/** WebSite structured data (site-wide). No SearchAction — there is no search route. */
export function websiteLd(locale: Locale): Record<string, unknown> {
  const isEn = locale === "en";
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: `${site.url}/`,
    name: isEn ? "RENTAL819 Hong Kong" : "RENTAL819 香港",
    alternateName: alternateNames(isEn),
    inLanguage: htmlLang[locale],
    publisher: { "@id": ORG_ID },
  };
}

/** FAQPage structured data from the FAQ groups. */
export function faqLd(
  groups: { items: { q: string; a: string }[] }[],
  locale: Locale,
): Record<string, unknown> {
  const url = `${site.url}/${locale}/faq`;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    url,
    // Must match the visible h1 on /faq.
    name: locale === "en" ? "Frequently asked questions" : "常見問題",
    inLanguage: htmlLang[locale],
    isPartOf: { "@id": WEBSITE_ID },
    publisher: { "@id": ORG_ID },
    mainEntity: groups.flatMap((g) =>
      g.items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    ),
  };
}

/**
 * BreadcrumbList structured data. `items` are absolute or site-relative URLs.
 * The @id is derived from the last crumb so the zh-hk and en breadcrumbs for
 * the same page stay distinct nodes.
 */
export function breadcrumbLd(
  items: { name: string; url: string }[],
): Record<string, unknown> {
  const absolute = (url: string) =>
    url.startsWith("http") ? url : `${site.url}${url}`;
  const last = items[items.length - 1];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": `${last ? absolute(last.url) : site.url}#breadcrumb`,
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absolute(it.url),
    })),
  };
}

/**
 * Article structured data for a long-form /guide doc.
 * `dateModified` is emitted only when the doc carries one — never invented,
 * and there is no attested publication date for any of these pages.
 */
export function articleLd(doc: GuideDoc, locale: Locale): Record<string, unknown> {
  const url = `${site.url}/${locale}/guide/${doc.slug}`;
  const updated = doc.updated;
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${url}#article`,
    mainEntityOfPage: url,
    isPartOf: { "@id": WEBSITE_ID },
    headline: doc.title,
    ...(doc.intro ? { description: doc.intro } : {}),
    inLanguage: htmlLang[locale],
    // The PageHero image rendered on every /guide/[slug] route.
    image: `${site.url}/images/tours/kansai-sakura-2026-04-08.jpg`,
    author: { "@id": ORG_ID },
    publisher: { "@id": ORG_ID },
    ...(updated ? { dateModified: updated } : {}),
  };
}

/**
 * Service structured data for /rental. The offer catalog mirrors the bike
 * categories actually rendered on the page, so each locale describes its own
 * cards. Prices are the 1-day (24 h) reference rents shown in the rate table
 * on /rental.
 */
export function serviceLd(
  locale: Locale,
  c: {
    name: string;
    description: string;
    categories: { title: string }[];
    offers?: { low: number; high: number };
  },
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": `${site.url}/${locale}/rental#service`,
    name: c.name,
    description: c.description,
    serviceType: "Motorcycle rental",
    provider: { "@id": ORG_ID },
    areaServed: { "@type": "Country", name: "Japan" },
    // Service has no inLanguage — the languages we serve riders in go here.
    availableLanguage: [...LANGUAGES],
    availableChannel: {
      "@type": "ServiceChannel",
      serviceUrl: `${site.url}/${locale}/rental`,
      servicePhone: { "@type": "ContactPoint", telephone: TEL },
    },
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: c.name,
      itemListElement: c.categories.map((cat) => ({
        "@type": "Service",
        name: cat.title,
        serviceType: "Motorcycle rental",
        provider: { "@id": ORG_ID },
      })),
    },
    ...(c.offers
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "HKD",
            lowPrice: c.offers.low,
            highPrice: c.offers.high,
            offerCount: RENT_TABLE.length,
          },
        }
      : {}),
  };
}

/**
 * Travel package services listed on /packages, rather than retail Products.
 * Each card advertises two service options with starting prices, not a bounded
 * price range. minPrice preserves that distinction without inventing a ceiling
 * or counting duration labels as independently priced offers. Reviews and
 * ratings must only be added once genuine reviews are visible on the page.
 */
export function packagesLd(
  locale: Locale,
  list: Package[],
): Record<string, unknown> {
  const url = `${site.url}/${locale}/packages`;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${url}#packages`,
    itemListOrder: "https://schema.org/ItemListUnordered",
    numberOfItems: list.length,
    itemListElement: list.map((p, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "Service",
        "@id": `${url}#${p.id}`,
        url: `${url}#${p.id}`,
        name: p.title,
        description: p.blurb,
        serviceType: "Self-drive motorcycle travel package",
        provider: {
          "@type": "Organization",
          name: site.travelAgent.name,
        },
        areaServed: { "@type": "Country", name: "Japan" },
        offers: [
          {
            name: locale === "en" ? "Flight + bike (no hotel)" : "機票＋電單車（不含住宿）",
            description: p.tiers,
            from: p.priceFrom,
          },
          {
            name: locale === "en" ? "Flight + hotel with breakfast + bike" : "機票＋住宿連早餐＋電單車",
            description: p.hotelDuration,
            from: p.hotelFrom,
          },
        ].map((option) => ({
          "@type": "Offer",
          name: option.name,
          description: option.description,
          url: `${url}#${p.id}`,
          priceSpecification: {
            "@type": "PriceSpecification",
            minPrice: option.from,
            priceCurrency: "HKD",
          },
          seller: {
            "@type": "Organization",
            name: site.travelAgent.name,
          },
        })),
      },
    })),
  };
}

/**
 * Guided tours on /tours. Offers are included only for departures whose card
 * currently shows a from-price (`pricedIds`), and the note is the same footnote
 * rendered under that price.
 */
export function toursLd(
  locale: Locale,
  list: Tour[],
  pricedIds: ReadonlySet<string>,
  priceNote: string,
): Record<string, unknown> {
  const url = `${site.url}/${locale}/tours`;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${url}#tours`,
    name: locale === "en" ? "Guided self-drive motorcycle tours" : "電單車自駕遊旅行團",
    description: providerNote[locale],
    itemListOrder: "https://schema.org/ItemListUnordered",
    numberOfItems: list.length,
    itemListElement: list.map((t, i) => {
      const itemUrl = `${url}#${t.id}`;
      const showPrice = pricedIds.has(t.id) && t.priceFrom != null;
      return {
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "Service",
          "@id": itemUrl,
          url: t.bookUrl ?? itemUrl,
          name: t.title,
          description: t.description,
          disambiguatingDescription: [t.dateLabel, t.duration, t.region].filter(Boolean).join(" · "),
          serviceType: locale === "en" ? "Guided motorcycle tour" : "電單車自駕遊旅行團",
          image: t.image ? `${site.url}${t.image}` : undefined,
          provider: {
            "@type": "Organization",
            name: site.travelAgent.name,
          },
          areaServed: { "@type": "Country", name: "Japan" },
          ...(showPrice
            ? {
                offers: {
                  "@type": "Offer",
                  url: t.bookUrl ?? itemUrl,
                  description: priceNote,
                  priceCurrency: "HKD",
                  priceSpecification: {
                    "@type": "PriceSpecification",
                    minPrice: t.priceFrom,
                    priceCurrency: "HKD",
                  },
                  seller: {
                    "@type": "Organization",
                    name: site.travelAgent.name,
                  },
                },
              }
            : {}),
        },
      };
    }),
  };
}

/**
 * ItemList of the named roads on /roads, flattened across regions.
 * No geo — lib/content/roads.ts carries no coordinates.
 */
export function roadsLd(
  locale: Locale,
  regions: RoadRegion[],
): Record<string, unknown> {
  const roads = regions.flatMap((r) => r.roads);
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "@id": `${site.url}/${locale}/roads#roads`,
    itemListOrder: "https://schema.org/ItemListUnordered",
    numberOfItems: roads.length,
    itemListElement: roads.map((road, i) => ({
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "TouristAttraction",
        name: road.name,
        description: road.blurb,
        address: {
          "@type": "PostalAddress",
          addressRegion: road.pref,
          addressCountry: "JP",
        },
      },
    })),
  };
}
