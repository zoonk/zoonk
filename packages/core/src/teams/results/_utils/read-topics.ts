import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { readStillShared } from "./still-shared";
import { hardTopicsSchema, helpedTopicsSchema } from "./topics-contract";

const MOST_SHOWN = 3;

function whose({ leads, role }: Pick<TeamsActor, "leads" | "role">) {
  return role === "runs" || role === "owns" ? { groupId: null } : { groupId: { in: [...leads] } };
}

export async function readTopics(
  db: PeopleDb,
  { actor, trainingId }: { actor: Pick<TeamsActor, "leads" | "role">; trainingId: string | null },
): Promise<{ hard: string[]; helped: "nearly" | "notYet" | "yes" | null }> {
  const latest = (kind: "hardLessons" | "helped") =>
    db.teamsTopics.findFirst({
      orderBy: [{ week: "desc" }, { id: "asc" }],
      where: { ...whose(actor), kind, trainingId },
    });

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
