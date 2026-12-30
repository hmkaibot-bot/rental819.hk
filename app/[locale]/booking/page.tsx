import Link from "next/link";
import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import { getDictionary } from "@/lib/dictionaries";
import { rentalContent } from "@/lib/content/rental";
import { site, waEnquiry } from "@/lib/site";
import { breadcrumbLd } from "@/lib/jsonld";
import PageHero from "@/components/PageHero";
import Breadcrumb from "@/components/Breadcrumb";
import BookingForm from "@/components/BookingForm";
import { listShopGroups } from "@/lib/catalogue/shops";
import { loadEquipmentBikes } from "@/lib/catalogue/equipment-index";
import { loadShopWeeklyClosedByName } from "@/lib/catalogue/shop-calendar";
import { popupActive } from "@/lib/promo/dec2026";
import { RT819_ITEMS } from "@/lib/reservations/items";
import { getCatalog } from "@/lib/reservations/items-store";
import { shopAreaLabel, shopLabel } from "@/lib/reservations/shop-labels";
import JsonLd from "@/components/JsonLd";
import TrustLine from "@/components/TrustLine";
import { WhatsAppIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: { locale: string } }): Metadata {
  const isEn = params.locale === "en";
  return pageMeta(
    params.locale,
    "/booking",
    isEn ? "Japan Motorcycle Rental Booking Form" : "日本租電單車預約表格",
    isEn
      ? "Japan motorcycle rental booking enquiry: 18+ with a full licence, IDP and passport. Book 1 week to 1 month ahead; our Hong Kong team replies in 3–5 working days."
      : "填表預約日本電單車租車：須年滿 18 歲並持正式駕駛執照、國際駕駛執照及護照，建議提前 1 星期至 1 個月預約，香港團隊 3–5 個工作天內回覆。",
  );
}

export default async function BookingPage({ params }: { params: { locale: string } }) {
  const locale: Locale = isLocale(params.locale) ? params.locale : "zh-hk";
  const dict = getDictionary(locale);
  const isEn = locale === "en";
  const [equipmentBikes, shops, priceRows, shopClosedWeekdays] = await Promise.all([
    loadEquipmentBikes(),
    listShopGroups(),
    bookingPrices(),
    loadShopWeeklyClosedByName(),
  ]);
  const shopGroups = shops.map((g) => ({
    area: g.areaJa,
    areaLabel: isEn ? g.areaEn || shopAreaLabel(g.areaJa, locale) : g.areaJa,
    shops: g.shops.map((s) => ({
      value: s.nameJa,
      label: isEn ? s.nameEn || shopLabel(s.nameJa, locale) : s.nameJa,
    })),
  }));

  const points = isEn
    ? [
        "18 or older, with a full licence, a valid International Driving Permit (IDP) and a passport",
        "Pick-up and return must be at the same branch",
        "Book 1 week to 1 month ahead (first-come, first-served)",
        "We reply within 3–5 working days in Chinese or English",
        "Payment by bank transfer / FPS within 3 working days of the invoice",
        "Cancellation: 20% 6 days before · 30% 2 days before · 50% same day · no-show non-refundable",
        ...(popupActive(new Date())
          ? ["Pick-ups 1–31 December 2026: 12% off bike rent + damage protection (accessories excluded)"]
          : []),
      ]
    : [
        "須年滿 18 歲，並持正式駕駛執照、國際駕駛執照（IDP）及護照",
        "租車及還車必須於同一分店",
        "建議提前 1 星期至 1 個月預約（先到先得）",
        "我們會於 3–5 個工作天內以中文或英文回覆",
        "以銀行匯款／轉數快於發票後 3 個工作天內付款",
        "取消：6 天前 20%・2 天前 30%・當日 50%・NO SHOW 不退款",
        ...(popupActive(new Date()) ? ["2026年12月1日至31日起租：車租＋車損保障 88折（配件不計）"] : []),
      ];

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: dict.nav.home, url: localePath(locale, "/") },
          { name: dict.nav.book, url: localePath(locale, "/booking") },
        ])}
      />
      <PageHero
        image="/images/tours/hokkaido-2026-07-30.jpg"
        eyebrow={dict.nav.book}
        title={isEn ? "Booking enquiry" : "預約查詢"}
        intro={
          isEn
            ? "Tell us what you'd like to ride and when. Our Hong Kong team handles the rest — in your language."
            : "話俾我哋知你想租咩車、幾時出發，其餘交俾香港團隊，以你熟悉的語言為你安排。"
        }
      >
        <Breadcrumb
          locale={locale}
          items={[{ label: dict.nav.home, href: "/" }, { label: dict.nav.book }]}
        />
      </PageHero>

      <section className="container-x py-16 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
          <div className="order-1 lg:order-1">
            <div className="card p-6 sm:p-8">
              {/* The aside (requirements, WhatsApp) sits below the form on phones. */}
              <p className="mb-5 text-sm text-ink-muted lg:hidden">
                {isEn
                  ? "18+ with a full licence, an IDP and a passport · Prefer to chat? "
                  : "須年滿 18 歲，並持正式駕駛執照、國際駕駛執照（IDP）及護照・想直接傾？"}
                <a
                  href={waEnquiry(locale, "rental", dict.nav.book)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cta="booking-mobile-wa"
                  className="font-semibold text-brand-700"
                >
                  WhatsApp {site.phone}
                </a>
              </p>
              <BookingForm
                locale={locale}
                shopGroups={shopGroups}
                equipmentBikes={equipmentBikes}
                priceRows={priceRows}
                shopClosedWeekdays={shopClosedWeekdays}
              />
            </div>
          </div>

          <aside className="order-2 space-y-6 lg:order-2">
            <div className="rounded-2xl bg-brand-950 p-6 text-white">
              <h2 className="text-lg font-bold">
                {isEn ? "Prefer to chat?" : "想直接傾？"}
              </h2>
              <p className="mt-2 text-sm text-brand-100">
                {isEn
                  ? "Message our team on WhatsApp for the fastest reply."
                  : "WhatsApp 我們的團隊，回覆最快。"}
              </p>
              <a
                href={waEnquiry(locale, "rental", dict.nav.book)}
                target="_blank"
                rel="noopener noreferrer"
                data-cta="booking-aside-wa"
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 py-3 text-sm font-semibold text-white hover:brightness-95"
              >
                <WhatsAppIcon className="h-5 w-5" />
                {site.phone}
              </a>
            </div>

            <TrustLine locale={locale} dict={dict} tone="light" />

            <ul className="space-y-3">
              {points.map((p) => (
                <li key={p} className="flex gap-2.5 text-sm text-ink-soft">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-600" />
                  {p}
                </li>
              ))}
              <li className="flex gap-2.5 text-sm text-ink-muted">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300" />
                {isEn
                  ? "The HK$ rental prices, payment method (FPS / bank transfer to Helmet King) and rental cancellation terms on this site apply to rentals booked through RENTAL819 Hong Kong; bookings made directly on rental819.com follow Rental819 Japan's own terms."
                  : "本站列明的港幣租車價目、付款方式（轉數快／銀行匯款予頭盔王）及租車取消條款，只適用於經 RENTAL819 香港預約的租車；直接於 rental819.com 預約者，以日本 Rental819 的條款為準。"}
              </li>
            </ul>

            {/* Riders land here before they've picked a bike or checked the
                numbers — the two pages that answer that are otherwise barely
                linked to from anywhere on the site. */}
            <p className="text-sm leading-6 text-ink-muted">
              {isEn ? "Still deciding? Read " : "仲未揀好？可先睇 "}
              <Link
                href={localePath(locale, "/rental")}
                className="font-semibold text-brand-700 hover:text-brand-800"
              >
                {rentalContent[locale].hero.title}
              </Link>
              {isEn ? " and " : " 同 "}
              <Link
                href={localePath(locale, "/guide/fees")}
                className="font-semibold text-brand-700 hover:text-brand-800"
              >
                {dict.guideMenu.fees}
              </Link>
              {isEn ? " before you send the form." : "，再填表提交。"}
            </p>
          </aside>
        </div>
      </section>
    </>
  );
}

/** Live fee_items prices, with the static catalogue if the database is down. */
async function bookingPrices() {
  try {
    const catalog = await getCatalog();
    if (catalog.length) {
      return catalog.map((it) => ({ code: it.code, unit_price: it.unit_price }));
    }
  } catch (err) {
    console.error("booking price catalogue", err);
  }
  return RT819_ITEMS.map((it) => ({ code: it.code, unit_price: it.unit_price }));
}
