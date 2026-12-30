import "server-only";
import { supabaseCatalogue } from "@/lib/supabase";
import { buildShopCalendar, type AvailDay, type ShopCalendar } from "./availability";

async function pageAll<T>(
  run: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  for (;;) {
    const { data, error } = await run(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
    from += 1000;
  }
  return rows;
}

function toAvailDay(row: { day: string; status: string; can_start: boolean }): AvailDay {
  return {
    day: String(row.day).slice(0, 10),
    status: row.status,
    canStart: Boolean(row.can_start),
  };
}

/** One active unit is enough: `store_close` is a branch-wide calendar mark. */
async function sampleUnitIds(storeIds: number[]): Promise<Map<number, number>> {
  const chosen = new Map<number, number>();
  const sb = supabaseCatalogue();
  if (!sb || !storeIds.length) return chosen;
  for (let i = 0; i < storeIds.length; i += 80) {
    const ids = storeIds.slice(i, i + 80);
    const rows = await pageAll<{ unit_id: number; store_id: number }>((from, to) =>
      sb
        .from("catalogue_units")
        .select("unit_id, store_id")
        .in("store_id", ids)
        .eq("active", true)
        .order("unit_id", { ascending: true })
        .range(from, to),
    );
    for (const row of rows) {
      if (!chosen.has(row.store_id)) chosen.set(row.store_id, row.unit_id);
    }
  }
  return chosen;
}

async function loadUnitCalendars(unitIds: number[], publishedOnly = false): Promise<Map<number, AvailDay[]>> {
  const grouped = new Map<number, AvailDay[]>();
  const sb = supabaseCatalogue();
  if (!sb || !unitIds.length) return grouped;
  for (let i = 0; i < unitIds.length; i += 40) {
    const ids = unitIds.slice(i, i + 40);
    const rows = await pageAll<{ unit_id: number; day: string; status: string; can_start: boolean }>((from, to) => {
      let q = sb
        .from("catalogue_availability")
        .select("unit_id, day, status, can_start")
        .in("unit_id", ids)
        .order("unit_id", { ascending: true })
        .order("day", { ascending: true })
        .range(from, to);
      if (publishedOnly) q = q.eq("can_start", true);
      return q;
    });
    for (const row of rows) {
      const list = grouped.get(row.unit_id) ?? [];
      list.push(toAvailDay(row));
      grouped.set(row.unit_id, list);
    }
  }
  return grouped;
}

export async function loadShopCalendar(storeId: number): Promise<ShopCalendar | null> {
  try {
    const units = await sampleUnitIds([storeId]);
    const unitId = units.get(storeId);
    if (!unitId) return null;
    const calendars = await loadUnitCalendars([unitId]);
    const days = calendars.get(unitId);
    if (!days?.length) return null;
    return buildShopCalendar(days);
  } catch (err) {
    console.error("shop calendar", err);
    return null;
  }
}

export async function loadShopWeeklyClosedForName(nameJa: string): Promise<number[]> {
  const sb = supabaseCatalogue();
  if (!sb || !nameJa) return [];
  try {
    const { data, error } = await sb
      .from("catalogue_shops")
      .select("store_id")
      .eq("active", true)
      .eq("name_ja", nameJa)
      .limit(1)
      .maybeSingle();
    if (error || !data) return [];
    const calendar = await loadShopCalendar(data.store_id as number);
    return calendar?.weeklyClosed ?? [];
  } catch (err) {
    console.error("shop weekly closed", err);
    return [];
  }
}

/** Weekly closed weekdays keyed by Japanese shop name, for the booking form. */
export async function loadShopWeeklyClosedByName(): Promise<Record<string, number[]>> {
  const out: Record<string, number[]> = {};
  const sb = supabaseCatalogue();
  if (!sb) return out;
  try {
    const shops = await pageAll<{ store_id: number; name_ja: string }>((from, to) =>
      sb.from("catalogue_shops").select("store_id, name_ja").eq("active", true).range(from, to),
    );
    const units = await sampleUnitIds(shops.map((s) => s.store_id));
    // The official booking window is enough to see a regular weekday off, and
    // keeps the booking page from pulling every unpublished future month.
    const calendars = await loadUnitCalendars([...units.values()], true);
    for (const shop of shops) {
      const unitId = units.get(shop.store_id);
      const days = unitId ? calendars.get(unitId) : undefined;
      if (!days?.length) continue;
      out[shop.name_ja] = buildShopCalendar(days).weeklyClosed;
    }
  } catch (err) {
    console.error("shop weekly closed", err);
  }
  return out;
}
