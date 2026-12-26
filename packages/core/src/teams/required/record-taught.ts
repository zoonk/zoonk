import "server-only";
import { type TransactionClient, foundRow, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsChange } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere, refuse } from "../access/teams-answer";
import { readToday } from "../people/_utils/read-today";
import { toProofFile } from "../proof/proof-files";
import { lockPeople } from "../work/_utils/lock-people";
import { type FinishedAnswer, finishWork } from "../work/finish-work";
import { giveMissing } from "../work/give-missing";
import { type WorkFacts } from "../work/work-facts";
import { openClasses } from "./_utils/open-class";
import { saySaidGroups, tickedSchema } from "./_utils/said-groups";
import { takesClass } from "./_utils/takes-class";
import { refuseThemselves } from "./_utils/themselves";
import { getCompanyDay } from "./_utils/today";
import { WHATS_LEFT, toWhatsLeft } from "./_utils/whats-left";
import { findLaw } from "./law-reader";
import { findOurTrainings } from "./our-trainings";

const MAX_ROOM = 200;
const MAX_PLACE = 120;
const MAX_TEACHER = 200;
const MAX_GROUPS = 10;

const placeSchema = z.string().trim().min(1).max(MAX_PLACE);

/** One after another: each holds its person, and two rooms recorded at once would wait on each other. */
function finishAll(
  tx: TransactionClient,
  {
    facts,
    now,
    organizationId,
    workIds,
  }: { facts: WorkFacts; now: Date; organizationId: string; workIds: readonly string[] },
): Promise<FinishedAnswer[]> {
  return workIds.reduce<Promise<FinishedAnswer[]>>(
    async (earlier, workId) => [
      ...(await earlier),
      await finishWork(tx, { facts, now, organizationId, workId }),
    ],
    Promise.resolve([]),
  );
}

/** Somebody in two groups is one person, done once both are. */
function countPeopleDone(
  works: readonly { personId: string }[],
  answers: readonly FinishedAnswer[],
): number {
  const isOpen = new Set(
    works.flatMap(({ personId }, index) => (answers[index]?.status === "done" ? [] : [personId])),
  );

  return new Set(works.flatMap(({ personId }) => (isOpen.has(personId) ? [] : [personId]))).size;
}

function countDone(answers: readonly FinishedAnswer[]): number {
  return answers.filter(({ status }) => status === "done").length;
}

export const recordTaught = defineTeamsChange({
  input: z.strictObject({
    at: placeSchema,
    by: z.string().trim().min(1).max(MAX_TEACHER),
    day: z.iso.date(),
    /** Of the people its law names, everyone this class was for. Each has a record and dates of its own. */
    lawGroups: z.array(z.string()).max(MAX_GROUPS).default([]),
    personIds: z.array(uuidSchema()).min(1).max(MAX_ROOM),
    sheet: z.string().optional(),
    ticked: tickedSchema.optional(),
    trainingId: uuidSchema(),
  }),
  name: "recordTaught",
  needs: "leads",
  output: z.object({
    /** Whoever took it since that day and began the next time: an older class can't be that one. */
    began: z.array(uuidSchema()),
    done: z.int().nonnegative(),
    left: z.array(z.object({ personId: uuidSchema(), what: z.enum(WHATS_LEFT) })),
  }),
  reach: "people",
  run: async (
    { actor, db, now, tx },
    { at, by, day, lawGroups, personIds, sheet, ticked = [], trainingId },
  ) => {
    refuseThemselves(actor, personIds);

    const { organizationId } = actor;
    const ids = [...new Set(personIds)].toSorted();
    const taughtOn = new Date(day);

    const [company, here, training, ours] = await Promise.all([
      db.query.teamsCompanies.findFirst().then(foundRow),
      db.$count(
        tables.teamsPeople,
        matching.teamsPeople({ id: { in: [...ids] }, leftOn: { isNull: true } }),
      ),
      db.query.teamsTrainings.findFirst({
        where: { id: trainingId, state: "ready" },
        with: { editions: { columns: { id: true } } },
      }),
      findOurTrainings(tx),
    ]);

    const file = sheet ? toProofFile(organizationId, sheet) : null;

    if (!training || here < ids.length || (sheet && !file)) {
      return notThere();
    }

    const law = findLaw(company, training);

    if (
      lawGroups.some(
        (group) => !law?.card.groups.some(({ id, question }) => id === group && !question),
      )
    ) {
      return notThere();
    }

    if (!takesClass({ law: law && { ...law, ours }, training })) {
      return refuse("notInRoom");
    }

    const today = getCompanyDay(company, now);

    if (taughtOn > today) {
      return refuse("notYet");
    }

    await lockPeople(tx, { organizationId, personIds: ids });
    // Before their records are written, which say until when they're good.
    await saySaidGroups(db, { law, personIds: ids, ticked });

    const { began, later, works } = await openClasses(
      { db, giverId: actor.personId, personIds: ids, training },
      { lawGroups, taughtOn },
    );

    const signature = file && { sheet: { cameOn: toIsoDay(today), fileUrl: file } };

    const answers = await finishAll(tx, {
      facts: { taught: { at, by, on: taughtOn }, ...(signature && { signature }) },
      now,
      organizationId,
      workIds: works.map(({ id }) => id),
    });

    // Next time's was set aside for a moment, and it's there again by its own day.
    await giveMissing(tx, { now, organizationId, personIds: later });

    const left = works.flatMap(({ personId }, index) => {
      const answer = answers[index];

      const what =
        answer?.status === "open"
          ? toWhatsLeft(answer.waitsFor, { isLaw: law !== null, wasTaught: true })
          : null;

      return what ? [{ personId, what }] : [];
    });

    return {
      aboutId: trainingId,
      after: {
        at,
        by,
        day,
        hasSheet: Boolean(file),
        people: new Set(works.map(({ personId }) => personId)).size,
      },
      before: null,
      isRepeat: works.length === 0,
      output: { began, done: countPeopleDone(works, answers), left },
    };
  },
  tool: false,
});

export const addSignedSheet = defineTeamsChange({
  input: z.strictObject({ sheet: z.string(), workIds: z.array(uuidSchema()).min(1).max(MAX_ROOM) }),
  name: "addSignedSheet",
  needs: "leads",
  output: z.object({ done: z.int().nonnegative(), open: z.int().nonnegative() }),
  reach: "people",
  run: async ({ actor, db, now, tx }, { sheet, workIds }) => {
    const { organizationId } = actor;

    const [{ today }, works] = await Promise.all([
      readToday(db, now),
      db.query.teamsWorks.findMany({
        orderBy: { personId: "asc" },
        where: {
          doneOn: { isNull: true },
          id: { in: [...workIds] },
          kind: "training",
          person: { leftOn: { isNull: true } },
        },
      }),
    ]);

    const file = toProofFile(organizationId, sheet);

    if (works.length < new Set(workIds).size || !file) {
      return notThere();
    }

    refuseThemselves(
      actor,
      works.map(({ personId }) => personId),
    );

    const answers = await finishAll(tx, {
      facts: { signature: { sheet: { cameOn: toIsoDay(today), fileUrl: file } } },
      now,
      organizationId,
      workIds: works.map(({ id }) => id),
    });

    const done = countDone(answers);

    return {
      aboutId: works[0]?.trainingId ?? null,
      after: { people: works.length, sheet: true },
      before: { sheet: false },
      output: { done, open: answers.length - done },
    };
  },
  tool: false,
});
