import { type TeamsTopics, tables } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { matching } from "../../access/matching";
import { FEWEST_PEOPLE } from "../../work/same-without-anyone";

type Said = Pick<TeamsTopics, "groupId" | "kind" | "week">;

/**
 * What was said of five people or more is shown while five of them are still there. With fewer, or with others in
 * their place who haven't taken that course, everybody would read it as being about whoever stayed.
 *
 * `trainingIds`: the courses asked about. Null for any of them.
 */
export async function readStillShared(
  db: PeopleDb,
  { groupIds, trainingIds }: { groupIds: readonly string[]; trainingIds: readonly string[] | null },
): Promise<(said: Said, trainingId: string | null) => boolean> {
  const [members, works] = await Promise.all([
    db.query.teamsGroupPeople.findMany({
      columns: { groupId: true, joinedOn: true, personId: true },
      where: { groupId: { in: [...groupIds] }, person: { leftOn: { isNull: true } } },
    }),
    db.$groups(
      tables.teamsWorks,
      { by: ["personId", "trainingId"], min: ["doneOn", "startedOn"] },
      matching.teamsWorks({
        kind: "training",
        person: { leftOn: { isNull: true } },
        startedOn: { isNotNull: true },
        ...(trainingIds && { trainingId: { in: [...trainingIds] } }),
      }),
    ),
  ]);

  const membersOf = Map.groupBy(members, ({ groupId }) => groupId);
  const worksOf = Map.groupBy(works, ({ trainingId }) => trainingId);

  return ({ groupId, kind, week }, trainingId) => {
    const there =
      groupId === null
        ? null
        : new Set(
            (membersOf.get(groupId) ?? [])
              .filter(({ joinedOn }) => joinedOn <= week)
              .map(({ personId }) => personId),
          );

    // Practice somebody picked alone counts too, and the company isn't told of it.
    if (kind === "hardPractice") {
      return there !== null && there.size >= FEWEST_PEOPLE;
    }

    const took = (trainingId === null ? works : (worksOf.get(trainingId) ?? [])).filter(
      ({ min: { doneOn, startedOn }, personId }) => {
        const day = kind === "helped" ? doneOn : startedOn;
        return day !== null && day <= week && (there === null || there.has(personId));
      },
    );

    return new Set(took.map(({ personId }) => personId)).size >= FEWEST_PEOPLE;
  };
}
