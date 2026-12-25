import { type Filter, asc, desc, sameAs } from "@zoonk/db";
import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { readStillShared } from "./still-shared";
import { hardTopicsSchema, helpedTopicsSchema } from "./topics-contract";

const MOST_SHOWN = 3;

function whose({ leads, role }: Pick<TeamsActor, "leads" | "role">) {
  return (
    role === "runs" || role === "owns"
      ? { groupId: { isNull: true } }
      : { groupId: { in: [...leads] } }
  ) satisfies Filter<"teamsTopics">;
}

export async function readTopics(
  db: PeopleDb,
  { actor, trainingId }: { actor: Pick<TeamsActor, "leads" | "role">; trainingId: string | null },
): Promise<{ hard: string[]; helped: "nearly" | "notYet" | "yes" | null }> {
  const latest = (kind: "hardLessons" | "helped") =>
    db.query.teamsTopics
      .findFirst({
        orderBy: (row) => [desc(row.week), asc(row.id)],
        where: { ...whose(actor), kind, trainingId: sameAs(trainingId) },
      })
      .then((row) => row ?? null);

  const [found, isStillShared] = await Promise.all([
    Promise.all([latest("hardLessons"), latest("helped")]),
    readStillShared(db, {
      groupIds: actor.leads,
      trainingIds: trainingId === null ? null : [trainingId],
    }),
  ]);

  const [hard, helped] = found.map((said) =>
    said && isStillShared(said, trainingId) ? said : null,
  );

  return {
    hard: (hardTopicsSchema.safeParse(hard?.topics).data ?? []).slice(0, MOST_SHOWN),
    helped: helpedTopicsSchema.safeParse(helped?.topics).data?.step ?? null,
  };
}
