import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CLI_CLIENT_ID } from "@zoonk/auth/cli-login-contract";
import { prisma, related } from "@zoonk/db";

const MAX_LOGINS = 200;

/**
 * Each machine's login is its one refresh token that hasn't renewed or been revoked. Revoking ends
 * a person's logins together, so they're listed by person. Expired ones stay until the daily purge,
 * at most a day. One ends by itself after 30 days without use.
 */
export async function listCliLoginsByPerson() {
  "use cache: private";
  await requireAdminRouteAccess();

  const logins = await prisma.orm.public.OauthRefreshToken.where({
    clientId: CLI_CLIENT_ID,
    revoked: null,
  })
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.asc()])
    .limit(MAX_LOGINS)
    .select("createdAt")
    .include("user", (user) => user.select("email", "id", "name"))
    .all();

  const people = logins.map((login) => ({ ...login, user: related(login.user) }));

  return [...Map.groupBy(people, (login) => login.user.id).values()].flatMap(([latest, ...older]) =>
    latest
      ? [
          // A login renews itself while it's used, so the newest token's date is its last use.
          { lastUsedAt: latest.createdAt, machines: older.length + 1, user: latest.user },
        ]
      : [],
  );
}
