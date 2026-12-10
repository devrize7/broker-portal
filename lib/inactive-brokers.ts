import type { Roster, RosterBroker } from "@/lib/roster";

export interface InactiveBrokerRow {
  name: string;
  email: string | null;
  hireDate: string | null;
  /**
   * Calendar day the roster recorded, `YYYY-MM-DD`. Null when the broker was
   * deactivated without a termination date — the date is not invented.
   */
  terminatedOn: string | null;
  /** `terminated` when a date was recorded, otherwise `inactive`. */
  status: "terminated" | "inactive";
}

/** `2026-06-01` or `2026-06-01T00:00:00.000Z` → `2026-06-01`. Anything else is no date. */
export function terminatedOn(value: string | null | undefined): string | null {
  if (!value) return null;
  const day = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

/**
 * Brokers who have been taken off the active roster. They stay in the feed
 * (`active: false`); this is the admin list. Newest termination first, and
 * anyone deactivated without a date after those.
 */
export function listInactiveBrokers(roster: Roster): InactiveBrokerRow[] {
  return roster.brokers
    .filter((b) => b.active === false)
    .map(toRow)
    .sort((a, b) => {
      if (a.terminatedOn && !b.terminatedOn) return -1;
      if (!a.terminatedOn && b.terminatedOn) return 1;
      if (a.terminatedOn && b.terminatedOn && a.terminatedOn !== b.terminatedOn) {
        return b.terminatedOn.localeCompare(a.terminatedOn);
      }
      return a.name.localeCompare(b.name);
    });
}

function toRow(b: RosterBroker): InactiveBrokerRow {
  const date = terminatedOn(b.departedAt);
  return {
    name: b.name,
    email: b.email,
    hireDate: b.hireDate,
    terminatedOn: date,
    status: date ? "terminated" : "inactive",
  };
}

/** What the broker history page should say about this person. Unknown names are not labeled terminated. */
export function brokerEmployment(
  roster: Roster,
  name: string
): { active: boolean; terminatedOn: string | null } {
  const broker = roster.byName.get(name);
  if (!broker) return { active: true, terminatedOn: null };
  return { active: broker.active, terminatedOn: terminatedOn(broker.departedAt) };
}
