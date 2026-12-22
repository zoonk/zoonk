import "server-only";
import { prisma } from "@zoonk/db";
import { z } from "zod";
import {
  CUSTOMER_TEXT_KEY,
  CUSTOMER_TEXT_NOTICE,
  customerNoticeSchema,
  customerSchema,
  toCustomer,
} from "../_utils/customer-text";
import { type Finished, countFinished } from "../_utils/learning";
import { afterSchema, nextSchema, readPage, toPage } from "../_utils/pages";
import { defineCapability } from "../define-capability";

const MAX_SEARCH = 100;
const MAX_WROTE = 50;

const personFields = {
  finishedLessons: z.int(),
  following: z.boolean(),
  id: z.uuid(),
  lastLessonAt: z.iso.datetime().nullable(),
};

/** Only people who accepted that the company sees who they are. Everyone else is a number. */
function agreed(organizationId: string) {
  return { consentedAt: { not: null }, organizationId, user: { isAnonymous: { not: true } } };
}

function sumFinished(finished: readonly Finished[], userId: string) {
  const own = finished.filter((row) => row.userId === userId);
  const last = own.map((row) => row.last.getTime());

  return {
    finishedLessons: own.reduce((total, row) => total + row.lessons, 0),
    lastLessonAt: last.length > 0 ? new Date(Math.max(...last)).toISOString() : null,
  };
}

export const listPeople = defineCapability({
  command: "people",
  description:
    "The people learning with the company who agreed it sees them, newest first: name, email and how many lessons they finished. Someone exports the whole list in the dashboard.",
  effect: "read",
  input: z.strictObject({
    after: afterSchema,
    following: z.boolean().optional().meta({ description: "true: only the ones who follow it" }),
    search: z
      .string()
      .trim()
      .min(1)
      .max(MAX_SEARCH)
      .optional()
      .meta({ description: "Part of a name or email" }),
  }),
  name: "list_people",
  output: z.object({
    next: nextSchema,
    notice: customerNoticeSchema,
    people: z.array(z.object({ [CUSTOMER_TEXT_KEY]: customerSchema, ...personFields })),
  }),
  path: "/people",
  role: "member",
  run: async ({ organizationId }, { after, following, search }) => {
    const contains = search && { contains: search, mode: "insensitive" as const };
    const who = agreed(organizationId);

    const found = await prisma.brandPerson.findMany({
      include: { user: true },
      orderBy: [{ consentedAt: "desc" }, { userId: "asc" }],
      where: {
        ...who,
        ...(following && { followedAt: { not: null } }),
        user: { ...who.user, ...(contains && { OR: [{ name: contains }, { email: contains }] }) },
      },
      ...readPage(after),
    });

    const { next, rows } = toPage(found, after);
    const finished = await countFinished({
      organizationId,
      userIds: rows.map((row) => row.userId),
    });

    return {
      data: {
        next,
        notice: CUSTOMER_TEXT_NOTICE,
        people: rows.map(({ followedAt, user, userId }) => ({
          [CUSTOMER_TEXT_KEY]: toCustomer(user),
          following: followedAt !== null,
          id: userId,
          ...sumFinished(finished, userId),
        })),
      },
      status: "ok",
    };
  },
  title: "People",
});

export const getPerson = defineCapability({
  command: "person",
  description:
    "One person who agreed the company sees them: what they asked for, and how far they are in each plan.",
  effect: "read",
  input: z.strictObject({ personId: z.uuid() }),
  name: "get_person",
  output: z.object({
    [CUSTOMER_TEXT_KEY]: customerSchema,
    ...personFields,
    notice: customerNoticeSchema,
    plans: z.array(
      z.object({
        finishedLessons: z.int(),
        problem: z.string().nullable(),
        problemId: z.uuid().nullable(),
        startedAt: z.iso.datetime(),
      }),
    ),
    wrote: z.array(
      z.object({
        [CUSTOMER_TEXT_KEY]: z.object({ words: z.string() }),
        at: z.iso.datetime(),
        problemId: z.uuid().nullable(),
      }),
    ),
  }),
  path: "/people/{personId}",
  role: "member",
  run: async ({ organizationId }, { personId }) => {
    const person = await prisma.brandPerson.findFirst({
      include: { user: true },
      where: { ...agreed(organizationId), userId: personId },
    });

    if (!person) {
      return { message: "No one who agreed to be seen has that id.", status: "notFound" };
    }

    const own = { organizationId, userId: personId };

    const [finished, goals, drafts] = await Promise.all([
      countFinished({ organizationId, userIds: [personId] }),
      prisma.goal.findMany({
        include: { brandProblem: { select: { title: true } } },
        orderBy: { id: "desc" },
        where: own,
      }),
      prisma.onboardingDraft.findMany({
        orderBy: { id: "desc" },
        take: MAX_WROTE,
        where: { ...own, prompt: { not: "" } },
      }),
    ]);

    return {
      data: {
        [CUSTOMER_TEXT_KEY]: toCustomer(person.user),
        following: person.followedAt !== null,
        id: personId,
        ...sumFinished(finished, personId),
        notice: CUSTOMER_TEXT_NOTICE,
        plans: goals.map((goal) => ({
          finishedLessons: finished.find((row) => row.goalId === goal.id)?.lessons ?? 0,
          problem: goal.brandProblem?.title ?? null,
          problemId: goal.brandProblemId,
          startedAt: goal.createdAt.toISOString(),
        })),
        wrote: drafts.map((draft) => ({
          [CUSTOMER_TEXT_KEY]: { words: draft.prompt },
          at: draft.createdAt.toISOString(),
          problemId: draft.brandProblemId,
        })),
      },
      status: "ok",
    };
  },
  title: "Person",
});
