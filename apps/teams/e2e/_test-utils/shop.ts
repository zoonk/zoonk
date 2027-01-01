import { randomUUID } from "node:crypto";
import { type BrowserContext, type Page } from "@playwright/test";
import { expect } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { courseOf } from "../../../../packages/core/src/teams/_test-utils/course-of";
import { db, foundRow, matching, tables } from "../../../../packages/db/src/index";
import { organizationFixture } from "../../../../packages/testing/src/fixtures/orgs";
import { playableLessonFixture } from "../../../../packages/testing/src/fixtures/playable-lessons";
import { signInNewPerson } from "../account";
import { startPaying } from "../paying";

const DAYS_THERE = 30;

export const HEAVY = {
  question: "A 70-pound sofa has to go to the van, ten steps away. What do you do?",
  reason: "Weight decides, not distance.",
  right: "Ask for a second person",
  title: "What takes two",
  wrong: "Take it alone, it’s only to the van",
};

export const TURNING = {
  question: "You’re holding a box and have to turn to the shelf. What moves first?",
  reason: "Your back stays straight the whole way.",
  right: "Feet first, then your body",
  title: "Turn with your feet",
  wrong: "Turn from the waist, it’s quicker",
};

function writeLesson(
  organizationId: string,
  { question, reason, right, title, wrong }: typeof HEAVY,
) {
  const options = [
    { id: "right", isCorrect: true, reason, text: right },
    { id: "wrong", isCorrect: false, reason: "That’s how most backs go.", text: wrong },
  ];

  return playableLessonFixture({
    lesson: { language: "en", organizationId, title, visibility: "private" },
    steps: [
      { content: { text: "Two people lift what one can’t.", title }, kind: "explanation" },
      { content: { basis: null, options, question }, kind: "check" },
      { content: { text: "Nobody is in that much of a hurry.", title }, kind: "explanation" },
    ],
  });
}

/** A company's own course, with both lessons written. */
export async function writeCourse(organizationId: string): Promise<{ trainingId: string }> {
  const [{ id: trainingId }, lessons] = await Promise.all([
    db
      .insert(tables.teamsTrainings)
      .values({ organizationId, state: "ready", title: "Safe lifting" })
      .returning()
      .then(foundRow),
    Promise.all([HEAVY, TURNING].map((lesson) => writeLesson(organizationId, lesson))),
  ]);

  const { id: courseId } = await courseOf(
    lessons.map(({ lesson }) => lesson),
    { organizationId },
  );

  const readyAt = toUTCMidnight(new Date(Date.now() - DAYS_THERE * MS_PER_DAY));

  await db
    .insert(tables.teamsEditions)
    .values({ courseId, language: "en", organizationId, readyAt, trainingId });

  return { trainingId };
}

export async function openShop({
  baseURL,
  lead,
  worker,
}: {
  baseURL: string | undefined;
  lead: BrowserContext;
  worker: BrowserContext;
}): Promise<{ company: string; group: string; trainingId: string; worker: string }> {
  const tag = uniqueTag();
  const company = `shop-${tag}`;
  const group = `Shop ${tag}`;
  const names = { lead: `Lena ${tag}`, worker: `Omar ${tag}` };
  const joined = toUTCMidnight(new Date(Date.now() - DAYS_THERE * MS_PER_DAY));

  const [{ id: organizationId }, ...emails] = await Promise.all([
    organizationFixture({ kind: "teams", name: company, slug: company }),
    signInNewPerson({ baseURL, context: lead, name: names.lead }),
    signInNewPerson({ baseURL, context: worker, name: names.worker }),
  ]);

  await db
    .insert(tables.teamsCompanies)
    .values({
      address: company,
      country: "US",
      languages: ["en"],
      organizationId,
      region: "NY",
      timeZone: "UTC",
    });

  const [team, users, { trainingId }] = await Promise.all([
    db
      .insert(tables.teamsGroups)
      .values({ name: group, organizationId })
      .returning()
      .then(foundRow),
    db.query.users.findMany({ where: { email: { in: [...emails] } } }),
    writeCourse(organizationId),
    startPaying(company),
  ]);

  await Promise.all(
    [names.lead, names.worker].map(async (name, index) => {
      const email = emails[index] ?? "";

      const { id: personId } = foundRow(
        await db
          .insert(tables.teamsPeople)
          .values({
            approvedAt: joined,
            email,
            firstDay: joined,
            id: randomUUID(),
            name,
            organizationId,
            userId: users.find((user) => user.email === email)?.id,
          })
          .returning(),
      );

      await db.insert(tables.teamsStays).values({ fromDay: joined, organizationId, personId });

      await db
        .insert(tables.teamsGroupPeople)
        .values({
          groupId: team.id,
          joinedOn: joined,
          leads: index === 0,
          organizationId,
          personId,
        });
    }),
  );

  return { company, group, trainingId, worker: names.worker };
}

export async function giveCourse(
  page: Page,
  { company, group, trainingId }: { company: string; group: string; trainingId: string },
): Promise<void> {
  await page.goto(`/c/${company}/courses/${trainingId}`);
  await page.getByRole("button", { name: "Give it to…" }).click();
  // The row, as a person presses it: its checkbox is only for screen readers, and the sheet slides in first.
  await page.getByRole("dialog").getByText(group, { exact: true }).click();
  await page.getByRole("button", { name: /^Give to \d/u }).click();

  await expect(page.getByText("Given to 2 people")).toBeVisible();
}

export async function moveAnswersBack(name: string): Promise<number> {
  const count =
    (
      await db
        .update(tables.teamsOwnAnswers)
        .set({ createdAt: new Date(Date.now() - 2 * MS_PER_DAY) })
        .where(matching.teamsOwnAnswers({ user: { name } }))
    ).rowCount ?? 0;

  return count;
}
