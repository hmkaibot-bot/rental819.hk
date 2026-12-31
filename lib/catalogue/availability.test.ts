import assert from "node:assert/strict";
import test from "node:test";
import {
  buildShopCalendar,
  inferWeeklyClosedDays,
  shopClosedForHandover,
  unitAvailable,
  weekdayUtc,
  type AvailDay,
} from "./availability.ts";

function day(iso: string, status: string, canStart = true): AvailDay {
  return { day: iso, status, canStart };
}

function range(start: string, end: string, status: string, canStart = true): AvailDay[] {
  const out: AvailDay[] = [];
  let cur = start;
  while (cur <= end) {
    out.push(day(cur, status, canStart));
    const [y, m, d] = cur.split("-").map(Number);
    cur = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  }
  return out;
}

/** Naha-style year-round shop: closed every Wednesday, window ends 30 Apr 2027. */
function nahaCalendar(): AvailDay[] {
  const days: AvailDay[] = [];
  for (const row of range("2027-01-03", "2027-04-30", "reservable", true)) {
    days.push(weekdayUtc(row.day) === 3 ? day(row.day, "store_close", true) : row);
  }
  for (const row of range("2027-05-01", "2027-06-30", "store_close", false)) {
    days.push(row);
  }
  return days;
}

test("allows a rental that spans a mid-rental shop closed day", () => {
  const days = [
    day("2027-04-05", "reservable"),
    day("2027-04-06", "reservable"),
    day("2027-04-07", "store_close"),
    day("2027-04-08", "reservable"),
    day("2027-04-09", "reservable"),
    day("2027-04-10", "reservable"),
    day("2027-04-11", "reservable"),
    day("2027-04-12", "reservable"),
  ];
  const calendar = buildShopCalendar(nahaCalendar());
  assert.equal(unitAvailable(days, "2027-04-05", "2027-04-12", calendar), true);
});

test("refuses pick-up or return on a published closed day", () => {
  const days = [
    day("2027-04-06", "reservable"),
    day("2027-04-07", "store_close"),
    day("2027-04-08", "reservable"),
  ];
  const calendar = buildShopCalendar(nahaCalendar());
  assert.equal(unitAvailable(days, "2027-04-07", "2027-04-08", calendar), false);
  assert.equal(unitAvailable(days, "2027-04-06", "2027-04-07", calendar), false);
  assert.equal(shopClosedForHandover("2027-04-07", calendar), true);
});

test("still blocks a mid-rental booked or held day", () => {
  const calendar = buildShopCalendar(nahaCalendar());
  const booked = [
    day("2027-04-05", "reservable"),
    day("2027-04-06", "scheduled"),
    day("2027-04-07", "store_close"),
    day("2027-04-08", "reservable"),
  ];
  const setup = [
    day("2027-04-05", "reservable"),
    day("2027-04-06", "setup_time"),
    day("2027-04-07", "store_close"),
    day("2027-04-08", "reservable"),
  ];
  const pending = [
    day("2027-04-05", "reservable"),
    day("2027-04-06", "not_available_yet"),
    day("2027-04-07", "store_close"),
    day("2027-04-08", "reservable"),
  ];
  assert.equal(unitAvailable(booked, "2027-04-05", "2027-04-08", calendar), false);
  assert.equal(unitAvailable(setup, "2027-04-05", "2027-04-08", calendar), false);
  assert.equal(unitAvailable(pending, "2027-04-05", "2027-04-08", calendar), false);
});

test("opens reservable days after the official can_start window", () => {
  const days = [
    day("2027-05-03", "reservable", false),
    day("2027-05-04", "reservable", false),
    day("2027-05-05", "reservable", false),
  ];
  const calendar = buildShopCalendar([
    ...range("2027-04-01", "2027-04-30", "reservable", true),
    ...range("2027-05-01", "2027-05-31", "reservable", false),
  ]);
  assert.equal(unitAvailable(days, "2027-05-03", "2027-05-05", calendar), true);
});

test("opens a whole-month store_close lockout for a year-round shop", () => {
  const calendarDays = nahaCalendar();
  const calendar = buildShopCalendar(calendarDays);
  const may = range("2027-05-03", "2027-05-06", "store_close", false);
  assert.equal(calendar.seasonal, false);
  assert.deepEqual(calendar.weeklyClosed, [3]);
  assert.equal(unitAvailable(may, "2027-05-03", "2027-05-06", calendar), true);
  assert.equal(shopClosedForHandover("2027-05-04", calendar), false);
});

test("still blocks pick-up or return on the usual weekday off in a lockout month", () => {
  const calendar = buildShopCalendar(nahaCalendar());
  const aroundWednesday = [
    day("2027-05-04", "store_close", false),
    day("2027-05-05", "store_close", false),
    day("2027-05-06", "store_close", false),
  ];
  assert.equal(weekdayUtc("2027-05-05"), 3);
  assert.equal(shopClosedForHandover("2027-05-05", calendar), true);
  assert.equal(unitAvailable(aroundWednesday, "2027-05-05", "2027-05-06", calendar), false);
  assert.equal(unitAvailable(aroundWednesday, "2027-05-04", "2027-05-05", calendar), false);
  assert.equal(unitAvailable(aroundWednesday, "2027-05-04", "2027-05-06", calendar), true);
});

test("keeps a genuine scheduled booking inside a future lockout month", () => {
  const calendar = buildShopCalendar(nahaCalendar());
  const days = [
    day("2027-05-03", "store_close", false),
    day("2027-05-04", "scheduled", false),
    day("2027-05-06", "store_close", false),
  ];
  assert.equal(unitAvailable(days, "2027-05-03", "2027-05-06", calendar), false);
});

test("does not open trailing closed months for a seasonal shop", () => {
  const days = [
    ...range("2027-01-01", "2027-03-31", "store_close", true),
    ...range("2027-04-15", "2027-04-30", "reservable", true),
    ...range("2027-05-01", "2027-11-07", "reservable", false),
    ...range("2027-11-08", "2027-12-30", "store_close", false),
  ];
  const calendar = buildShopCalendar(days);
  assert.equal(calendar.seasonal, true);
  assert.equal(shopClosedForHandover("2027-12-10", calendar), true);
  assert.equal(
    unitAvailable(range("2027-12-10", "2027-12-12", "store_close", false), "2027-12-10", "2027-12-12", calendar),
    false,
  );
});

test("treats dates past the synced horizon as open except the weekly day off", () => {
  const calendar = buildShopCalendar(nahaCalendar());
  assert.equal(unitAvailable([], "2028-01-03", "2028-01-06", calendar), true);
  assert.equal(shopClosedForHandover("2028-01-05", calendar), true);
  assert.equal(unitAvailable([], "2028-01-05", "2028-01-06", calendar), false);
});

test("infers weekly closed days only from months the shop operated", () => {
  assert.deepEqual(inferWeeklyClosedDays(nahaCalendar()), [3]);
  const twoDays = [
    ...range("2027-03-01", "2027-03-31", "reservable", true).map((row) =>
      weekdayUtc(row.day) === 2 || weekdayUtc(row.day) === 3 ? day(row.day, "store_close", true) : row,
    ),
  ];
  assert.deepEqual(inferWeeklyClosedDays(twoDays), [2, 3]);
});

test("a seasonal shop stays closed past the synced horizon", () => {
  const calendar = buildShopCalendar([
    ...range("2027-01-01", "2027-03-31", "store_close", true),
    ...range("2027-04-15", "2027-10-31", "reservable", false),
  ]);
  assert.equal(calendar.seasonal, true);
  assert.equal(shopClosedForHandover("2028-01-10", calendar), true);
  assert.equal(unitAvailable([], "2028-01-10", "2028-01-12", calendar), false);
});

test("a fully closed published window is seasonal, not seven weekly days off", () => {
  const days = range("2027-01-01", "2027-04-30", "store_close", true);
  assert.deepEqual(inferWeeklyClosedDays(days), []);
  assert.equal(buildShopCalendar(days).seasonal, true);
});
