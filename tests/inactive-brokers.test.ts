import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: { execute: async () => ({ rows: [] }) } }));
import { buildRoster, SEED_BROKERS } from "@/lib/roster";
import { getActiveBrokerNames } from "@/lib/broker-mapping";
import { loadsForBroker, type CountableLoad } from "@/lib/load-query";
import { brokerEmployment, listInactiveBrokers, terminatedOn } from "@/lib/inactive-brokers";

const roster = buildRoster(SEED_BROKERS);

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

describe("listInactiveBrokers", () => {
  it("keeps terminated brokers off the active list and on the admin list", () => {
    const active = getActiveBrokerNames(roster);
    expect(active).not.toContain("Chase Long");
    expect(active).not.toContain("Brian Pollock");
    expect(active).not.toContain("Joe Corbett");

    const inactive = listInactiveBrokers(roster);
    expect(inactive.map((b) => b.name)).toEqual(["Chase Long", "Brian Pollock", "Joe Corbett"]);
    expect(inactive.map((b) => b.terminatedOn)).toEqual(["2026-06-01", "2026-05-01", null]);
    expect(inactive.map((b) => b.status)).toEqual(["terminated", "terminated", "inactive"]);
    // Joe was deactivated with no date. The list must not invent one.
    expect(inactive[2].terminatedOn).toBeNull();
  });

  it("reads a timestamp's calendar day and rejects a non-date", () => {
    expect(terminatedOn("2026-06-01T04:00:00.000Z")).toBe("2026-06-01");
    expect(terminatedOn("not-a-date")).toBeNull();
    expect(terminatedOn(null)).toBeNull();
  });

  it("does not label an unknown name as terminated", () => {
    expect(brokerEmployment(roster, "Grant Morse")).toEqual({ active: true, terminatedOn: null });
    expect(brokerEmployment(roster, "Chase Long")).toEqual({
      active: false,
      terminatedOn: "2026-06-01",
    });
    expect(brokerEmployment(roster, "Nobody")).toEqual({ active: true, terminatedOn: null });
  });
});

describe("loadsForBroker after a termination", () => {
  const oldLoad = load({ loadNumber: "old", salesRep: "Chase Long", pickupYmd: "2026-06-01" });
  const inherited = load({
    loadNumber: "inherited",
    salesRep: "Chase Long, Grant Morse",
    pickupYmd: "2026-08-01",
  });
  const successor = load({
    loadNumber: "successor",
    salesRep: "Grant Morse",
    pickupYmd: "2026-11-20",
  });
  const all = [oldLoad, inherited, successor];

  it("shows the terminated broker the loads that still resolve to them", () => {
    expect(loadsForBroker(all, roster, "Chase Long").map((l) => l.loadNumber)).toEqual(["old"]);
  });

  it("keeps the successor's later load on the successor, and in the full set", () => {
    expect(loadsForBroker(all, roster, "Grant Morse").map((l) => l.loadNumber)).toEqual([
      "inherited",
      "successor",
    ]);
    // Customer activity reads this full set. Terminating Chase does not drop
    // the November load out of it.
    expect(all.map((l) => l.pickupYmd)).toContain("2026-11-20");
  });

  it("still withholds inactive-only loads from an active broker's book", () => {
    expect(loadsForBroker([oldLoad], roster, "Grant Morse")).toEqual([]);
  });
});

const requireAdminMock = vi.hoisted(() => vi.fn());
const getRosterMock = vi.hoisted(() => vi.fn());

vi.mock("@/lib/route-auth", () => ({ requireAdmin: requireAdminMock }));
vi.mock("@/lib/roster", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/roster")>();
  return { ...actual, getRoster: getRosterMock };
});

import { GET } from "@/app/api/admin/inactive-brokers/route";

describe("GET /api/admin/inactive-brokers", () => {
  beforeEach(() => {
    requireAdminMock.mockReset().mockResolvedValue({ isAdmin: true, response: null });
    getRosterMock.mockReset().mockResolvedValue(roster);
  });

  it("refuses a non-admin before reading the roster", async () => {
    requireAdminMock.mockResolvedValue({
      isAdmin: false,
      response: Response.json({ error: "Forbidden" }, { status: 403 }),
    });
    const res = await GET();
    expect(res.status).toBe(403);
    expect(getRosterMock).not.toHaveBeenCalled();
  });

  it("returns only inactive brokers to an admin", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.brokers.map((b: { name: string }) => b.name)).toEqual([
      "Chase Long",
      "Brian Pollock",
      "Joe Corbett",
    ]);
    expect(body.brokers.some((b: { name: string }) => b.name === "Tom Licata")).toBe(false);
  });
});
