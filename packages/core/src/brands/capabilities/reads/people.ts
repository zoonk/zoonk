import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { countPages } from "../../_utils/list-page";
import { followsOf } from "../../following/_utils/follows-of";
import { countFinishedLessons, listPageFinishes } from "../../people/_utils/finished-lessons";
import {
  PEOPLE_VIEWS,
  type PlanName,
  namedPeople,
  sharedRequests,
  toSharedAccount,
} from "../../people/_utils/named-people";
import { countNamedPeople, listPeople as listNamedPeople } from "../../people/_utils/people-page";
import { listLearning } from "../../people/_utils/person-learning";
import {
  CUSTOMER_TEXT_KEY,
  CUSTOMER_TEXT_NOTICE,
  customerNoticeSchema,
} from "../_utils/customer-text";
import { nextPageSchema, pageSchema, toNextPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const MAX_SEARCH = 100;
const MAX_WROTE = 50;

const listedCustomer = z.object({
  email: z.string(),
  learning: z.string().nullable(),
  name: z.string(),
});

const customer = z.object({ email: z.string(), name: z.string(), username: z.string().nullable() });

const learningTitle = z.object({ title: z.string() });
const ownWords = z.object({ words: z.string() });

function nameOf({ title }: PlanName): string {
  return title ?? "A personal plan";
}

export const listPeople = defineCapability({
  command: "people",
  description:
    "The people who agreed the company sees them, newest first: name, email, what they're learning and how many lessons they finished. Someone who only follows it shared their name and email, nothing they learn. get_numbers counts the rest. Someone exports the whole list in the dashboard.",
  effect: "read",
  input: z.strictObject({
    page: pageSchema,
    search: z
      .string()
      .trim()
      .min(1)
      .max(MAX_SEARCH)
      .optional()
      .meta({ description: "Part of a name or email" }),
    view: z
      .enum(PEOPLE_VIEWS)
      .default("everyone")
      .meta({ description: "team: its own members. jobs: people preparing for an opening" }),
  }),
  name: "list_people",
  output: z.object({
    nextPage: nextPageSchema,
    notice: customerNoticeSchema,
    people: z.array(
      z.object({ [CUSTOMER_TEXT_KEY]: listedCustomer, finishedLessons: z.int(), id: uuidSchema() }),
    ),
  }),
  path: "/people",
  role: "member",
  run: async ({ organizationId, seesTeam }, { page, search, view }) => {
    const [people, total] = await Promise.all([
      listNamedPeople({ organizationId, page, search, seesTeam, view }),
      countNamedPeople({ organizationId, search, view }),
    ]);

    return {
      data: {
        nextPage: toNextPage({ page, pages: countPages(total) }),
        notice: CUSTOMER_TEXT_NOTICE,
        people: people.map(({ email, id, learning, lessons, name }) => ({
          [CUSTOMER_TEXT_KEY]: { email, learning: learning && nameOf(learning), name },
          finishedLessons: lessons,
          id,
        })),
      },
      status: "ok",
    };
  },
  summary: "People who agreed you see them",
  title: "People",
});

export const getPerson = defineCapability({
  command: "person",
  description:
    "One person who agreed the company sees them: what they asked for, the lessons they finished on its page, and how far they are in each thing they're learning. For someone who only follows it, their name and email.",
  effect: "read",
  input: z.strictObject({ personId: uuidSchema() }),
  name: "get_person",
  output: z.object({
    [CUSTOMER_TEXT_KEY]: customer,
    finished: z
      .array(z.object({ at: z.iso.datetime(), lessonId: uuidSchema(), title: z.string() }))
      .meta({ description: "Lessons of the company's page, the newest first" }),
    finishedLessons: z.int().meta({ description: "All of them, a job's and a team's included" }),
    following: z.boolean(),
    id: uuidSchema(),
    learning: z.array(
      z.object({
        [CUSTOMER_TEXT_KEY]: learningTitle,
        done: z.int().meta({ description: "Lessons done, of `total`" }),
        total: z.int(),
      }),
    ),
    notice: customerNoticeSchema,
    wrote: z.array(
      z.object({
        [CUSTOMER_TEXT_KEY]: ownWords,
        at: z.iso.datetime(),
        problemId: uuidSchema().nullable(),
      }),
    ),
  }),
  path: "/people/{personId}",
  role: "member",
  run: async ({ organizationId, seesTeam }, { personId }) => {
    const person = await db.query.brandPeople.findFirst({
      where: { ...namedPeople({ organizationId, view: "everyone" }), userId: personId },
      with: {
        user: {
          columns: { email: true, name: true, username: true },
          with: { follows: { columns: { id: true }, limit: 1, where: followsOf(organizationId) } },
        },
      },
    });

    if (!person) {
      return { message: "No one who agreed to be seen has that id.", status: "notFound" };
    }

    const [lessons, finished, learning, drafts] = await Promise.all([
      countFinishedLessons({ organizationId, seesTeam, userIds: [personId] }),
      listPageFinishes({ organizationId, userId: personId }),
      listLearning({ organizationId, seesTeam, userId: personId }),
      db.query.onboardingDrafts.findMany({
        limit: MAX_WROTE,
        orderBy: { id: "desc" },
        where: { ...sharedRequests(organizationId), prompt: { ne: "" }, userId: personId },
      }),
    ]);

    const { email, name, username } = toSharedAccount(person);

    return {
      data: {
        [CUSTOMER_TEXT_KEY]: { email, name, username },
        finished: finished.map(({ finishedAt, lessonId, title }) => ({
          at: finishedAt,
          lessonId,
          title,
        })),
        finishedLessons: lessons.get(personId) ?? 0,
        following: person.user.follows.length > 0,
        id: personId,
        learning: learning.map(({ done, title, total }) => ({
          [CUSTOMER_TEXT_KEY]: { title: nameOf({ title }) },
          done,
          total,
        })),
        notice: CUSTOMER_TEXT_NOTICE,
        wrote: drafts.map((draft) => ({
          [CUSTOMER_TEXT_KEY]: { words: draft.prompt },
          at: draft.createdAt.toISOString(),
          problemId: draft.brandProblemId,
        })),
      },
      status: "ok",
    };
  },
  summary: "One person, and how far they are",
  title: "Person",
});
