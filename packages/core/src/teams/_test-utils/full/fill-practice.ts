import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { eq, foundRow, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { sofaArrivedTorn } from "../../../practice/ready/sofa-arrived-torn";
import { pickScene } from "../../../practice/scene";
import { hashPage } from "../../../practice/situations";
import { type TeamsWorld } from "../teams-world";

/** Long enough for a practice to come back, weekend included. */
export const DAYS_AGO = 6;

const scene = pickScene({ page: sofaArrivedTorn.page, timesBefore: 0 });
const page = { isHard: false, language: "en", scene };

const said = (runId: string, userId: string, marks: object) => ({
  marks: { ...NO_MARKS, ...marks },
  mood: 3,
  position: 1,
  runId,
  side: "person" as const,
  userId,
  words: "When do you need it by?",
});

const REVIEW = {
  moment: 1,
  note: "It turned here.",
  title: "You asked first",
  tryThis: "Ask again.",
};

/** Nina's: one that went well and has its review, one that ended in danger, one shown and answered, one of her own. */
async function fillRuns({ db: client, people, practice, refunds }: TeamsWorld): Promise<void> {
  const { userId } = people.nina;
  const { situationId } = practice;
  const lastWeek = addDays(new Date(), -DAYS_AGO);

  const runs = await client
    .insert(tables.practiceRuns)
    .values([
      {
        channel: "chat",
        endedAt: new Date(),
        ending: "theyLeft",
        page,
        result: {
          counts: true,
          leaves: "agreed",
          review: {
            ...REVIEW,
            lessons: [
              {
                givenId: refunds.workOf("nina"),
                lessonId: foundRow(refunds.lessons[0]).id,
                minutes: 3,
                title: "The day decides",
              },
            ],
          },
        },
        situationId,
        userId,
        workId: practice.askedWorkOf("nina"),
      },
      {
        channel: "chat",
        endedAt: new Date(),
        ending: "danger",
        page: { ...page, tryOf: situationId },
        result: { danger: "selfHarm" },
        userId,
      },
      {
        channel: "colleague",
        endedAt: new Date(),
        ending: "personLeft",
        page: { ...page, side: "play" },
        result: { partner: { name: "Marcus Lee", runId: practice.runOf("marcus") } },
        situationId,
        userId,
        workId: refunds.workOf("nina"),
      },
      { channel: "colleague", page: { ...page, side: "play" }, situationId, userId },
      { channel: "chat", page: { ...page, scene: { ...scene, title: "Ask for a raise" } }, userId },
      {
        channel: "chat",
        createdAt: lastWeek,
        endedAt: lastWeek,
        ending: "personLeft",
        page,
        result: { counts: true },
        situationId,
        userId: people.noah.userId,
      },
    ])
    .returning();

  await client
    .insert(tables.practiceLines)
    .values([
      ...runs.map(({ id, userId: whose }) => ({
        mood: 3,
        position: 0,
        runId: id,
        side: "other" as const,
        userId: whose,
        words: scene.opening,
      })),
      ...runs.map((run) =>
        said(run.id, run.userId, { asked: true, goalsBroken: [1], goalsMet: [0], worse: [0] }),
      ),
    ]);
}

async function fillShown(world: TeamsWorld): Promise<void> {
  await world.db
    .update(tables.teamsShownPractices)
    .set({ answer: "Say it's free first.", answerLine: 0, answeredAt: new Date() })
    .where(eq(tables.teamsShownPractices.id, world.shownBy("nina")));
}

async function fillSituation({ db: client, practice }: TeamsWorld): Promise<void> {
  const edited = { ...sofaArrivedTorn.page, offer: "The one on display, on Friday." };

  await client
    .update(tables.teamsSituations)
    .set({
      editedPage: edited,
      test: { problems: ["tooEasy"], wins: { good: 4, lazy: 1, rude: 0 } },
      testedHash: hashPage(edited),
    })
    .where(eq(tables.teamsSituations.id, practice.situationId));
}

export async function fillPractice(world: TeamsWorld): Promise<void> {
  await fillRuns(world);
  await fillShown(world);
  await fillSituation(world);
}
