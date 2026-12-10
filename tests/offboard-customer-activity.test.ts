import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildRoster, SEED_BROKERS, type RosterBroker } from "@/lib/roster";
import type { CountableLoad } from "@/lib/load-query";

/**
 * The offboarding screen (house accounts) and the broker book were both
 * judging "last load" on one rep's rows. Advanced Commodities kept shipping
 * under a successor; the date froze on the departed rep's last pickup and
 * later read as six months with no load.
 *
 * `today` is pinned. These assertions must not depend on the clock.
 */

const fetchCountableLoadsMock = vi.hoisted(() => vi.fn());
const fetchOpenArRowsMock = vi.hoisted(() => vi.fn());
const getRosterMock = vi.hoisted(() => vi.fn());
const requireAdminMock = vi.hoisted(() => vi.fn());
const requireBrokerAccessMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/db", () => ({ db: { execute: async () => ({ rows: [] }) } }));
vi.mock("@/lib/load-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/load-query")>();
  return {
    ...actual,
    fetchCountableLoads: fetchCountableLoadsMock,
    fetchOpenArRows: fetchOpenArRowsMock,
  };
});
vi.mock("@/lib/roster", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/roster")>();
  return { ...actual, getRoster: getRosterMock };
});
vi.mock("@/lib/route-auth", () => ({
  requireAdmin: requireAdminMock,
  requireBrokerAccess: requireBrokerAccessMock,
}));
vi.mock("@/lib/date-ranges", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/date-ranges")>();
  return { ...actual, todayET: () => "2026-12-10" };
});

import { GET as houseAccounts } from "@/app/api/house-accounts/route";
import { GET as brokerHistory } from "@/app/api/broker/history/route";
import { GET as brokerCustomer } from "@/app/api/broker/customer/route";

function load(over: Partial<CountableLoad>): CountableLoad {
  return {
    loadNumber: "1",
    customer: "Advanced Commodities",
    salesRep: "Chase Long",
    pickupYmd: "2026-06-01",
    weekKey: "2026-06-01",
    origin: "Dallas, TX",
    destination: "Atlanta, GA",
    carrier: "Some Carrier",
    status: "delivered",
    revenue: 4000,
    carrierCost: 3000,
    lumperRevenue: 0,
    lumperCost: 0,
    ...over,
  };
}

/** Chase's book, then the loads Oath ran after he was no longer the rep. */
const loads: CountableLoad[] = [
  load({ loadNumber: "old", salesRep: "Chase Long", pickupYmd: "2026-06-01" }),
  // Still carries his name, but an active rep is on it too — credited to them
  // once Chase is inactive, and to Chase while he is still active.
  load({
    loadNumber: "shared",
    salesRep: "Chase Long, Grant Morse",
    pickupYmd: "2026-08-01",
    revenue: 2000,
    carrierCost: 1500,
  }),
  // The load that was getting dropped: booked under the successor only.
  load({
    loadNumber: "successor",
    salesRep: "Grant Morse",
    pickupYmd: "2026-11-20",
    revenue: 5000,
    carrierCost: 4200,
  }),
  load({
    loadNumber: "quiet",
    customer: "Quiet Shipper",
    salesRep: "Chase Long",
    pickupYmd: "2026-01-15",
  }),
];

function withChaseActive(): RosterBroker[] {
  return SEED_BROKERS.map((b) =>
    b.name === "Chase Long" ? { ...b, active: true, departedAt: null } : b
  );
}

beforeEach(() => {
  fetchCountableLoadsMock.mockReset().mockResolvedValue(loads);
  fetchOpenArRowsMock.mockReset().mockResolvedValue([]);
  requireAdminMock.mockReset().mockResolvedValue({ isAdmin: true, response: null });
  requireBrokerAccessMock.mockReset().mockImplementation(async (name: string) => ({
    ok: true,
    broker: name,
    isAdmin: true,
    response: null,
  }));
});

describe("offboarding review counts loads booked after the rep left", () => {
  it("does not leave Advanced Commodities frozen on the departed rep's last load", async () => {
    // Seed roster: Chase Long is already inactive (departed 2026-06-01).
    getRosterMock.mockResolvedValue(buildRoster(SEED_BROKERS));

    const res = await houseAccounts(
      new NextRequest("http://localhost/api/house-accounts?preset=all")
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    const advanced = body.active.find(
      (c: { customer: string }) => c.customer === "Advanced Commodities"
    );
    expect(advanced).toMatchObject({
      status: "active",
      lastLoadDate: "2026-11-20",
      daysSinceLastLoad: 20,
    });
    // Only Chase's own June load is in the house slice. The November load
    // belongs to Grant, and it still has to move the date.
    expect(advanced.lifetime.loads).toBe(1);
    expect(body.dormant.map((c: { customer: string }) => c.customer)).not.toContain(
      "Advanced Commodities"
    );

    const quiet = body.dormant.find((c: { customer: string }) => c.customer === "Quiet Shipper");
    expect(quiet).toMatchObject({ status: "dormant", lastLoadDate: "2026-01-15" });
  });

  it("moves the date on the departing rep's own book once the account is reassigned", async () => {
    // Still on the roster, loads already being booked under Grant. His slice
    // ends 2026-08-01 (131 days — Not running) unless the successor's load counts.
    getRosterMock.mockResolvedValue(buildRoster(withChaseActive()));

    const res = await brokerHistory(
      new NextRequest(
        "http://localhost/api/broker/history?broker=Chase%20Long&preset=all&weeks=4"
      )
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const advanced = body.customers.active.find(
      (c: { customer: string }) => c.customer === "Advanced Commodities"
    );
    expect(advanced).toMatchObject({
      status: "active",
      lastLoadDate: "2026-11-20",
      daysSinceLastLoad: 20,
    });
    expect(
      body.customers.dormant.find(
        (c: { customer: string }) => c.customer === "Advanced Commodities"
      )
    ).toBeUndefined();

    const detail = await brokerCustomer(
      new NextRequest(
        "http://localhost/api/broker/customer?broker=Chase%20Long&customer=Advanced%20Commodities&preset=all"
      )
    );
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({
      customer: "Advanced Commodities",
      status: "active",
      lastLoadDate: "2026-11-20",
      daysSinceLastLoad: 20,
    });
  });
});
