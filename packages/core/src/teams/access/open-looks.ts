import "server-only";
import { type Filter, type TransactionClient } from "@zoonk/db";
import { type PersonLook, toDrawnFace } from "../people/person-look-contract";
import { type ColumnReads, openColumns } from "./column-reads";
import { openDoor } from "./open-door";

const INITIALS: PersonLook = { drawnFace: null, photo: null };

const READ = ["approvedAt", "drawnFace", "id", "leftOn", "userId"] as const;

export type FindsLooks = {
  /**
   * How each of them looks: the face they picked, or the photo of the account they log in with. It's of whoever is
   * there, so nobody who only asked to join or who left has one.
   */
  findLooks: (personIds: readonly string[]) => Promise<(personId: string) => PersonLook>;
};

/** `filter` is whom this door may name. Their account is read here, and nothing of it but the photo leaves. */
export function openLooks(tx: TransactionClient, filter: Filter<"teamsPeople">): FindsLooks {
  const { query } = openDoor(tx, { teamsPeople: { filled: {}, filter } });

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `READ` are the columns its type names.
  const rows = openColumns(query.teamsPeople, { by: READ, shows: READ }) as ColumnReads<
    "teamsPeople",
    (typeof READ)[number]
  >;

  return {
    findLooks: async (personIds) => {
      if (personIds.length === 0) {
        return () => INITIALS;
      }

      const people = await rows.findMany({
        where: {
          approvedAt: { isNotNull: true },
          id: { in: [...new Set(personIds)] },
          leftOn: { isNull: true },
        },
      });

      const userIds = people.flatMap(({ drawnFace, userId }) =>
        userId && !drawnFace ? [userId] : [],
      );

      const accounts =
        userIds.length > 0
          ? await tx.query.users.findMany({
              columns: { id: true, image: true },
              where: { id: { in: userIds } },
            })
          : [];

      const photos = new Map(accounts.map(({ id, image }) => [id, image]));

      const looks = new Map(
        people.map(({ drawnFace, id, userId }): [string, PersonLook] => [
          id,
          { drawnFace: toDrawnFace(drawnFace), photo: (userId && photos.get(userId)) ?? null },
        ]),
      );

      return (personId) => looks.get(personId) ?? INITIALS;
    },
  };
}
