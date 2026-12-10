import { describe, expect, it } from "vitest";
import { inactiveBrokersAccess, isPortalAdminEmail } from "@/lib/admin-access";

describe("portal admin identity boundary", () => {
  it.each([
    "jacob@gowithoath.com",
    "kevin.mccaig@gowithoath.com",
    "brett@gowithoath.com",
    "scott.monroe@gowithoath.com",
    // Casing and stray whitespace must not decide an admin boundary.
    "Scott.Monroe@gowithoath.com",
    "  scott.monroe@gowithoath.com  ",
  ])("allows %s", (email) => {
    expect(isPortalAdminEmail(email)).toBe(true);
  });

  it.each([
    "tom.licata@gowithoath.com",
    "broker@gowithoath.com",
    "kevin.mccaig@gowithoath.com.attacker.example",
    "scott.monroe@gowithoath.com.attacker.example",
    "scott.monroe@example.com",
    "",
  ])("denies %s", (email) => {
    expect(isPortalAdminEmail(email)).toBe(false);
  });
});

describe("terminated-broker routes", () => {
  it("hides the page and forbids the API for a non-admin", () => {
    expect(inactiveBrokersAccess("/inactive-brokers", false)).toBe("not-found");
    expect(inactiveBrokersAccess("/inactive-brokers/", false)).toBe("not-found");
    expect(inactiveBrokersAccess("/api/admin/inactive-brokers", false)).toBe("forbidden");
    expect(inactiveBrokersAccess("/api/admin/inactive-brokers/", false)).toBe("forbidden");
  });

  it("allows an admin through both", () => {
    expect(inactiveBrokersAccess("/inactive-brokers", true)).toBe("allow");
    expect(inactiveBrokersAccess("/api/admin/inactive-brokers", true)).toBe("allow");
  });

  it("leaves every other route alone", () => {
    expect(inactiveBrokersAccess("/leaderboard", false)).toBeNull();
    expect(inactiveBrokersAccess("/api/leaderboard", false)).toBeNull();
    expect(inactiveBrokersAccess("/api/admin/broker-scorecard", false)).toBeNull();
    expect(inactiveBrokersAccess("/house-accounts", false)).toBeNull();
  });
});
