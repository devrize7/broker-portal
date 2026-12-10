export const ADMIN_EMAILS = new Set([
  "jacob@gowithoath.com",
  "kevin.mccaig@gowithoath.com",
  "brett@gowithoath.com",
  "scott.monroe@gowithoath.com",
]);

export function isPortalAdminEmail(email: string | null | undefined): boolean {
  return ADMIN_EMAILS.has((email ?? "").trim().toLowerCase());
}

/** Pages and APIs that list terminated brokers. Anything else is not this gate. */
export function inactiveBrokersAccess(
  pathname: string,
  isAdmin: boolean
): "allow" | "not-found" | "forbidden" | null {
  const page = pathname === "/inactive-brokers" || pathname.startsWith("/inactive-brokers/");
  const api =
    pathname === "/api/admin/inactive-brokers" ||
    pathname.startsWith("/api/admin/inactive-brokers/");
  if (!page && !api) return null;
  if (isAdmin) return "allow";
  return api ? "forbidden" : "not-found";
}
