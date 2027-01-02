import "server-only";
import { tables } from "@zoonk/db";
import { matching } from "../../access/matching";
import { type SystemDb } from "../../access/system-db";
import { type Member } from "./list-contract";

export async function leaveTeams(db: SystemDb, joined: readonly Member[]): Promise<void> {
  await Promise.all(
    [...Map.groupBy(joined, ({ groupId }) => groupId)].map(([groupId, members]) =>
      db
        .delete(tables.teamsGroupPeople)
        .where(
          matching.teamsGroupPeople({
            groupId,
            personId: { in: members.map(({ personId }) => personId) },
          }),
        ),
    ),
  );
}
