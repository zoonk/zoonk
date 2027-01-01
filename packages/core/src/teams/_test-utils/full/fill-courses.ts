import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { addDays } from "@zoonk/utils/calendar-day";
import { sofaArrivedTorn } from "../../../practice/ready/sofa-arrived-torn";
import { payloadSchema } from "../../proposals/proposal-contract";
import { readBrief, toBrief } from "../../trainings/brief";
import { DIANE } from "../practice-world";
import { type TeamsWorld } from "../teams-world";

const FAR_OFF = new Date("2099-01-08");
const LONG_AGO = new Date("2026-01-08");

/** Two pages, so the first one has another after it, read for the draft. */
async function fillDocument({ db: client, draft, organizationId, people }: TeamsWorld) {
  const documentId = draft.addressId;

  const sources = await Promise.all(
    ["Above $2,000, a lead has to agree.", "The box is ours to pay."].map((text, index) =>
      sourceFixture({
        createdAt: addDays(LONG_AGO, index),
        extractedText: text,
        organizationId,
        title: `Refund policy ${index + 1}`,
        visibility: "private",
      }),
    ),
  );

  await db
    .insert(tables.brandDocumentSources)
    .values(
      sources.map(({ id: sourceId }, index) => ({
        createdAt: addDays(LONG_AGO, index),
        documentId,
        sourceId,
      })),
    );

  await db
    .update(tables.brandDocuments)
    .set({ problem: "pagesUnread", state: "failed", unreadPages: [3] })
    .where(eq(tables.brandDocuments.id, draft.oldDocumentId));

  const training = foundRow(
    await client.query.teamsTrainings.findFirst({ where: { id: draft.trainingId } }),
  );

  const brief = readBrief(training.brief);
  const [asked, open] = brief.questions;

  const note = foundRow(
    await client
      .insert(tables.teamsNotes)
      .values({
        answer: "We do",
        answeredAt: LONG_AGO,
        fromId: people.writer.id,
        kind: "question",
        toId: people.leo.id,
        trainingId: draft.trainingId,
        words: "Who pays?",
      })
      .returning(),
  );

  await client
    .update(tables.teamsTrainings)
    .set({
      brief: toBrief({
        ...brief,
        documentIds: [documentId, draft.fileId],
        questions: [
          { ...foundRow(asked), answer: "We do", noteId: note.id },
          ...(open ? [open] : []),
        ],
        untold: { [draft.lessonId]: ["big-orders"] },
        words: "big orders",
      }),
      keeperId: people.writer.id,
    })
    .where(eq(tables.teamsTrainings.id, draft.trainingId));

  await client
    .update(tables.teamsPoints)
    .set({
      earlierWords: "Above $1,000, a lead has to agree.",
      lessonId: draft.lessonId,
      settledById: people.writer.id,
      sourceId: foundRow(sources[0]).id,
      why: "Taught in the first lesson",
    })
    .where(eq(tables.teamsPoints.id, draft.pointId));
}

async function fillProposal({ db: client, draft, groupId, practice, refunds }: TeamsWorld) {
  const { trainingId } = refunds;
  const to = { groupIds: [groupId("Support")], kind: "teams" as const };

  const { clientId } = foundRow(
    await db
      .insert(tables.oauthClients)
      .values({ clientId: crypto.randomUUID(), name: "Claude", redirectUris: [], scopes: [] })
      .returning(),
  );

  await client
    .update(tables.teamsProposals)
    .set({
      clientId,
      payload: payloadSchema.parse({
        give: {
          by: { day: "2099-01-08", kind: "day" },
          everyMonths: 12,
          to,
          what: { kind: "training", trainingId },
        },
        message: { about: { id: trainingId, kind: "training" }, to, words: "Two lessons to go." },
        path: {
          things: [
            { at: "09:30", day: 1, kind: "learn", trainingId },
            { at: null, day: 2, kind: "practice", situationId: practice.situationId },
            { at: null, day: 3, kind: "meet", who: { kind: "lead" }, words: "Say hello" },
          ],
          title: "First month",
        },
        reason: "Support keeps asking about big orders",
        situation: { page: { ...sofaArrivedTorn.page, person: DIANE } },
      }),
      why: "Not now",
    })
    .where(eq(tables.teamsProposals.id, draft.proposalId));
}

/** What people of Support were given besides, one thing of each kind that says something of its own. */
async function fillGiven(world: TeamsWorld): Promise<void> {
  const { db: client, groupId, people, practice, refunds } = world;
  const { trainingId } = refunds;
  const givenById = people.leo.id;

  const given = await client
    .insert(tables.teamsAssignments)
    .values([
      { atTime: "10:00", dueInDays: 5, givenById, kind: "language", language: "es" },
      {
        dueInMonths: 6,
        everyMonths: 12,
        givenById,
        kind: "training",
        trainingId: world.lifting.trainingId,
      },
      { dueOn: FAR_OFF, givenById, kind: "situation", situationId: practice.situationId },
      { checkerId: people.leo.id, givenById, kind: "task", words: "Show Leo your notes" },
      {
        dueOn: FAR_OFF,
        givenById,
        kind: "news",
        newsVersion: 2,
        trainingId,
        whoeverJoins: false,
        words: "A lead agrees now.",
      },
    ])
    .returning();

  await client
    .insert(tables.teamsAssignmentTargets)
    .values(given.map(({ id }) => ({ assignmentId: id, groupId: groupId("Support") })));

  await client
    .insert(tables.teamsWorks)
    .values(
      given.map(({ id, dueOn, kind, situationId, trainingId: about }) => ({
        assignmentId: id,
        dueOn: dueOn ?? FAR_OFF,
        kind,
        personId: people.nina.id,
        situationId,
        trainingId: about,
      })),
    );

  await client
    .update(tables.teamsTrainings)
    .set({
      askKeeperOn: LONG_AGO,
      policyDocumentId: world.draft.addressId,
      situationId: practice.situationId,
    })
    .where(eq(tables.teamsTrainings.id, trainingId));

  await client
    .insert(tables.teamsNotes)
    .values({
      answerBy: FAR_OFF,
      fromId: people.carla.id,
      kind: "question",
      toId: people.elena.id,
      trainingId,
      words: "Who signs for it?",
    });
}

/** Of the last days, since the files and the pages of a month go by them. */
async function fillDone({ db: client, people, refunds }: TeamsWorld): Promise<void> {
  const today = new Date(new Date().toISOString().slice(0, "2026-01-15".length));

  await client
    .update(tables.teamsWorks)
    .set({
      doneOn: today,
      plannedMinutes: 45,
      recordedOn: today,
      result: "passed",
      signature: {
        policy: {
          at: new Date().toISOString(),
          how: "tap",
          language: "en",
          name: "Marcus Lee",
          on: "2026-04-08",
          signedInWith: null,
          textHash: "how-we-refund",
        },
      },
      startedOn: today,
    })
    .where(eq(tables.teamsWorks.id, refunds.workOf("marcus")));

  await client
    .insert(tables.teamsProofs)
    .values({
      code: randomUUID(),
      doneOn: today,
      personId: people.marcus.id,
      personName: "Marcus Lee",
      source: "here",
      title: "Refunds after 30 days",
      trainingId: refunds.trainingId,
      workId: refunds.workOf("marcus"),
    });

  await client
    .update(tables.teamsPeople)
    .set({ number: "1057" })
    .where(eq(tables.teamsPeople.id, people.marcus.id));
}

export async function fillCourses(world: TeamsWorld): Promise<void> {
  await fillDocument(world);
  await fillProposal(world);
  await fillGiven(world);
  await fillDone(world);
}
