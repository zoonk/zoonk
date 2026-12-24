import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere } from "../teams/access/teams-answer";
import { type PracticeRun, runPageSchema, runResultSchema } from "./practice-run";

/** What was said is kept for as long, so later there's nothing left to show. */
const DAYS_ASKED = 30;

const howSchema = z.enum(["agreed", "fedUp", "outOfTime", "personLeft"]);

/** Null for one with nothing to show: still going on, thrown away, in danger or with a colleague. */
function toShowable({ channel, endedAt, ending, id, page, result }: PracticeRun) {
  const { data } = runPageSchema.safeParse(page);
  const { leaves } = runResultSchema.parse(result ?? {});
  const how = howSchema.safeParse(ending === "theyLeft" ? (leaves ?? "fedUp") : ending);

  return endedAt && data && how.success && channel !== "colleague"
    ? { endedAt, how: how.data, name: data.scene.person.name, runId: id }
    : null;
}

/** A lead who gives it to their whole team has it too, and shows nobody. */
async function findGivers(db: OwnDb, assignments: readonly { givenById: string | null }[]) {
  const [me, givers] = await Promise.all([
    db.teamsPerson.findFirst(),
    db.colleagues.findMany({
      where: { id: { in: assignments.flatMap(({ givenById }) => givenById ?? []) } },
    }),
  ]);

  return givers.filter(({ id }) => id !== me?.id);
}

export type AskedToShow = {
  /** The practices they could pick. */
  runs: NonNullable<ReturnType<typeof toShowable>>[];
  situationId: string;
  title: string;
  /** Who asked. */
  to: string;
  workId: string;
};

/**
 * What somebody practiced and was asked to show one of, and hasn't. It never holds the work open: practicing is
 * what counts, and which one they show is theirs to pick. Taking one back asks again.
 */
export async function readAsked(db: OwnDb, now: Date): Promise<AskedToShow[]> {
  const since = new Date(now.getTime() - DAYS_ASKED * MS_PER_DAY);

  const works = await db.teamsWork.findMany({
    orderBy: [{ practicedOn: "asc" }, { id: "asc" }],
    where: { practicedOn: { gte: since } },
  });

  const assignments = await db.teamsAssignment.findMany({
    where: { id: { in: works.map(({ assignmentId }) => assignmentId) }, showOne: true },
  });

  if (assignments.length === 0) {
    return [];
  }

  const [shown, names, runs, trainings] = await Promise.all([
    db.teamsShownPractice.findMany({
      where: { assignmentId: { in: assignments.map(({ id }) => id) } },
    }),
    findGivers(db, assignments),
    db.practiceRun.findMany({
      orderBy: [{ createdAt: "desc" }],
      where: { workId: { in: works.map(({ id }) => id) } },
    }),
    db.teamsTraining.findMany({
      where: { id: { in: works.flatMap(({ trainingId }) => trainingId ?? []) } },
    }),
  ]);

  const situationOf = (work: (typeof works)[number]) =>
    work.situationId ?? trainings.find(({ id }) => id === work.trainingId)?.situationId ?? null;

  const situations = await db.teamsSituation.findMany({
    where: { id: { in: works.flatMap((work) => situationOf(work) ?? []) } },
  });

  const isShown = new Set(shown.map(({ assignmentId }) => assignmentId));

  return works.flatMap((work) => {
    const assignment = assignments.find(({ id }) => id === work.assignmentId);
    const to = names.find(({ id }) => id === assignment?.givenById)?.name;
    const situation = situations.find(({ id }) => id === situationOf(work));

    return assignment && to && situation && !isShown.has(assignment.id)
      ? [
          {
            runs: runs
              .filter(({ workId }) => workId === work.id)
              .flatMap((run) => toShowable(run) ?? []),
            situationId: situation.id,
            title: situation.title,
            to,
            workId: work.id,
          },
        ]
      : [];
  });
}

/** Who asked to be shown one of what somebody was given. Null when nobody did. */
export async function readWhoAsked(db: OwnDb, workId: string | null): Promise<string | null> {
  const work = workId ? await db.teamsWork.findFirst({ where: { id: workId } }) : null;

  const assignment = work
    ? await db.teamsAssignment.findFirst({ where: { id: work.assignmentId, showOne: true } })
    : null;

  const [giver] = assignment ? await findGivers(db, [assignment]) : [];

  return giver?.name ?? null;
}

/** Their practices of one thing, to pick the one somebody asked to see. */
export const seeWhatToShow = defineOwnRead({
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeWhatToShow",
  output: z.object({
    runs: z.array(
      z.object({ endedAt: z.date(), how: howSchema, name: z.string(), runId: uuidSchema() }),
    ),
    title: z.string(),
    to: z.string(),
  }),
  run: async ({ db, now }, { workId }) => {
    const asked = await readAsked(db, now);
    return asked.find((ask) => ask.workId === workId) ?? notThere();
  },
});
