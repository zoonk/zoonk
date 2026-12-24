import "server-only";
import { BRANDS_CLI_CLIENT_ID } from "@zoonk/auth/brand-access-contract";
import { and, or, prisma, related } from "@zoonk/db";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { getPersonName } from "../_utils/person-name";
import { holdsRole } from "../team/roles";
import { readToolAddresses } from "./_utils/tool-address";

export type BrandConnection = {
  /** The site that published it; null when that isn't known. */
  address: string | null;
  /** This person may end it: it's their own, or a tool's in the company they manage. */
  canEnd: boolean;
  clientId: string;
  kind: "cli" | "tool";
  /** Tools renew every hour they're used, so it's right to the hour. */
  lastUsedAt: Date;
  name: string;
  person: { id: string; name: string };
};

/**
 * The AI tools and command lines that can reach this company for its team, last used first. A
 * command line works for all its person's companies, so only they can end it.
 */
export async function listBrandConnections({
  organizationId,
}: { organizationId?: string } = {}): Promise<
  | BrandRefusal
  | {
      connections: BrandConnection[];
      status: "ready";
      /** Whether they see what only the team does; null for anyone who can't change that. */
      toolsSeeTeam: boolean | null;
    }
> {
  "use cache: private";

  const actor = await getBrandReader(organizationId);

  if (actor.status !== "ready") {
    return actor;
  }

  const company = actor.organizationId;

  const [site, tokens] = await Promise.all([
    prisma.orm.public.BrandSite.where({ organizationId: company }).firstOrThrow(),
    prisma.orm.public.OauthRefreshToken.where({ revoked: null })
      .where((token) =>
        and(
          or(token.referenceId.eq(company), token.clientId.eq(BRANDS_CLI_CLIENT_ID)),
          token.expiresAt.gt(new Date()),
          token.user.some((user) => user.members.some({ organizationId: company })),
        ),
      )
      .include("client", (client) => client.select("name", "uri"))
      .include("user", (user) => user.select("email", "name"))
      .orderBy((token) => token.createdAt.desc())
      .distinct("clientId", "userId")
      .all(),
  ]);

  return {
    connections: tokens.map(({ client, clientId, createdAt, user, userId }) => {
      const kind = clientId === BRANDS_CLI_CLIENT_ID ? "cli" : "tool";
      const isOwn = userId === actor.userId;

      return {
        address: readToolAddresses({ clientId, uri: related(client).uri })[0] ?? null,
        canEnd: isOwn || (kind === "tool" && holdsRole(actor.role, "admin")),
        clientId,
        kind,
        lastUsedAt: createdAt,
        name: related(client).name ?? clientId,
        person: { id: userId, name: getPersonName(related(user)) },
      };
    }),
    status: "ready",
    toolsSeeTeam: actor.role === "owner" ? site.toolsSeeTeam : null,
  };
}
