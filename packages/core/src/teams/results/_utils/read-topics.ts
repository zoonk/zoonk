import { type PeopleDb } from "../../access/company-db";
import { type TeamsActor } from "../../access/teams-actor";
import { hardTopicsSchema, helpedTopicsSchema } from "./topics-contract";

const MOST_SHOWN = 3;

/** Whose orders this person reads: whoever runs it everybody's, whoever leads a team that team's. */
function whose({ leads, role }: Pick<TeamsActor, "leads" | "role">) {
  return role === "runs" || role === "owns" ? { groupId: null } : { groupId: { in: [...leads] } };
}

/** The latest order of what's hard in a course, or in everything a team learned, made on a Monday. */
export async function readTopics(
  db: PeopleDb,
  { actor, trainingId }: { actor: Pick<TeamsActor, "leads" | "role">; trainingId: string | null },
): Promise<{ hard: string[]; helped: "nearly" | "notYet" | "yes" | null }> {
  const latest = (kind: "hardLessons" | "helped") =>
    db.teamsTopics.findFirst({
      orderBy: [{ week: "desc" }, { id: "asc" }],
      where: { ...whose(actor), kind, trainingId },
    });

  const [hard, helped] = await Promise.all([latest("hardLessons"), latest("helped")]);

  return {
    hard: (hardTopicsSchema.safeParse(hard?.topics).data ?? []).slice(0, MOST_SHOWN),
    helped: helpedTopicsSchema.safeParse(helped?.topics).data?.step ?? null,
  };
}
