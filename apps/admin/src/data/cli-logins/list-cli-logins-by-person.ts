import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CLI_CLIENT_ID } from "@zoonk/auth/cli-login-contract";
import { asc, db, desc } from "@zoonk/db";

const MAX_LOGINS = 200;

/**
 * Each machine's login is its one refresh token that hasn't renewed or been revoked. Revoking ends
 * a person's logins together, so they're listed by person. Expired ones stay until the daily purge,
 * at most a day. One ends by itself after 30 days without use.
 */
export async function listCliLoginsByPerson() {
  "use cache: private";
  await requireAdminRouteAccess();

  const logins = await db.query.oauthRefreshTokens.findMany({
    columns: { createdAt: true },
    limit: MAX_LOGINS,
    orderBy: (row) => [desc(row.createdAt), asc(row.id)],
    where: { clientId: CLI_CLIENT_ID, revoked: { isNull: true } },
    with: { user: { columns: { email: true, id: true, name: true } } },
  });

  return [...Map.groupBy(logins, (login) => login.user.id).values()].flatMap(([latest, ...older]) =>
    latest
      ? [
          // A login renews itself while it's used, so the newest token's date is its last use.
          { lastUsedAt: latest.createdAt, machines: older.length + 1, user: latest.user },
        ]
      : [],
  );
}
