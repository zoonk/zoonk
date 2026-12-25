import "server-only";
import { type Filter, type TransactionClient, matching, tables } from "@zoonk/db";
import { type Counts } from "../../access/open-door";
import { everyCompanyDb } from "../../access/system-db";

/** Let in, there now and with an account, as whoever presses anything has to be. */
export const CAN_ACT = {
  approvedAt: { isNotNull: true },
  leftOn: { isNull: true },
  stays: { toDay: { isNull: true } },
  userId: { isNotNull: true },
} as const satisfies Filter<"teamsPeople">;

/**
 * Who owns a company now. The role alone doesn't say it: somebody invited to own it who hasn't come yet can't stop a
 * plan. Everything that asks for an owner asks here.
 */
export const OWNS_NOW = { ...CAN_ACT, role: "owns" } as const satisfies Filter<"teamsPeople">;

/** Whether somebody owns it without these. Ask under the company's lock, before one of them stops. */
export async function hasOtherOwner(
  db: Counts<"teamsPeople">,
  personIds: readonly string[],
): Promise<boolean> {
  const others = await db.$count(
    tables.teamsPeople,
    matching.teamsPeople({ ...OWNS_NOW, id: { notIn: [...personIds] } }),
  );

  return others > 0;
}

/**
 * Companies nobody owns. One our team opened waits for its first owner, who is the only one on its list until they
 * come, so it isn't among them.
 */
export function listOwnerless(client: TransactionClient, organizationIds?: readonly string[]) {
  return everyCompanyDb(client).query.teamsCompanies.findMany({
    columns: { closedAt: true, organizationId: true },
    where: {
      AND: [
        { NOT: { people: OWNS_NOW } },
        {
          people: {
            OR: [
              { role: { ne: "owns" } },
              { userId: { isNotNull: true } },
              { leftOn: { isNotNull: true } },
            ],
          },
        },
      ],
      ...(organizationIds && { organizationId: { in: [...organizationIds] } }),
    },
  });
}
