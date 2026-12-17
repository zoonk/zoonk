/** Run it through `pnpm dev:persona`, which passes the URLs `pnpm dev` serves. */
import { parseArgs } from "node:util";
import { finishSeededLessonWriting } from "@zoonk/core/seed/finish-seeded-lesson-writing";
import { SCENARIO_STATES } from "@zoonk/core/seed/seed";
import { prisma } from "@zoonk/db";
import { SEED_LANGUAGES, type SeedLanguage } from "@zoonk/db/prisma/seed/_utils/localize";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { logInfo, reportFailure } from "@zoonk/utils/logger";
import { getDateInTimeZone, isValidTimeZone } from "@zoonk/utils/time-zone";
import { getMainPageUrl } from "@zoonk/utils/url";
import {
  type PersonaCloneRequest,
  type PersonaRequest,
  clonePersona,
  createPersona,
  hasPlus,
  listPersonaNames,
} from "./_utils/personas";
import { startPersonaWriting } from "./_utils/start-persona-writing";
import { getTestLearnerRefusal } from "./_utils/test-learners";

const USAGE = [
  "Usage: pnpm dev:persona <name> [--day <n>] [--away <days>] [--plus|--free] [--tz <zone>] [--locale en|pt] [--words-locale en|pt] [--state <state>]",
  "--words-locale sets the language of the learner’s prompt, answers and memory. Defaults to the study locale.",
  "       pnpm dev:persona --from <email> [--day <n> | --away <days>] [--plus|--free] [--tz <zone>]",
  "       pnpm dev:persona --finish-writing <lesson id>",
  "--finish-writing gives a --state lesson-writing lesson its written screens with no model call.",
].join("\n");

function parseWholeNumber(
  value: string | undefined,
  { min, name }: { min: number; name: string },
): number | undefined {
  if (value === undefined) {
    return;
  }

  const number = Number(value);

  if (!Number.isInteger(number) || number < min) {
    throw new Error(`--${name} takes a whole number from ${min}, not "${value}".`);
  }

  return number;
}

function parsePlus({ free, plus }: { free?: boolean; plus?: boolean }): boolean | undefined {
  if (plus && free) {
    throw new Error("Pick --plus or --free, not both.");
  }

  return plus || (free ? false : undefined);
}

function isSeedLanguage(value: string): value is SeedLanguage {
  return SEED_LANGUAGES.some((language) => language === value);
}

type ParsedRequest =
  | { kind: "clone"; request: PersonaCloneRequest }
  | { kind: "finish"; lessonId: string }
  | { kind: "seeded"; request: PersonaRequest };

function parseRequest(): ParsedRequest {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      away: { type: "string" },
      day: { type: "string" },
      "finish-writing": { type: "string" },
      free: { type: "boolean" },
      from: { type: "string" },
      locale: { type: "string" },
      plus: { type: "boolean" },
      state: { type: "string" },
      tz: { type: "string" },
      "words-locale": { type: "string" },
    },
  });

  const [name] = positionals;
  const wordsLanguage = values["words-locale"];
  const finishing = values["finish-writing"];

  if (finishing !== undefined) {
    if (positionals.length > 0 || Object.keys(values).length > 1) {
      throw new Error("--finish-writing takes only the lesson's id.");
    }

    return { kind: "finish", lessonId: finishing };
  }

  if (values.tz !== undefined && !isValidTimeZone(values.tz)) {
    throw new Error(`--tz takes a time zone such as America/Sao_Paulo, not "${values.tz}".`);
  }

  const options = {
    awayDays: parseWholeNumber(values.away, { min: 0, name: "away" }),
    day: parseWholeNumber(values.day, { min: 1, name: "day" }),
    plus: parsePlus(values),
    timeZone: values.tz,
  };

  const state = SCENARIO_STATES.find((known) => known === values.state);

  if (values.state !== undefined && !state) {
    throw new Error(`--state takes ${SCENARIO_STATES.join(", ")}, not "${values.state}".`);
  }

  if (values.from !== undefined) {
    if (name || values.locale !== undefined || wordsLanguage !== undefined || state) {
      throw new Error(
        "--from copies a learner as they are: pass no persona name, --locale, --words-locale or --state.",
      );
    }

    return { kind: "clone", request: { ...options, from: values.from } };
  }

  if (!name) {
    throw new Error(`${USAGE}\nPersonas: ${listPersonaNames().join(", ")}.`);
  }

  if (values.locale !== undefined && !isSeedLanguage(values.locale)) {
    throw new Error(`--locale takes ${SEED_LANGUAGES.join(" or ")}, not "${values.locale}".`);
  }

  if (wordsLanguage !== undefined && !isSeedLanguage(wordsLanguage)) {
    throw new Error(`--words-locale takes ${SEED_LANGUAGES.join(" or ")}, not "${wordsLanguage}".`);
  }

  return {
    kind: "seeded",
    request: {
      ...options,
      language: values.locale,
      name: name.toLowerCase(),
      state,
      wordsLanguage,
    },
  };
}

function daysSince(date: Date, timeZone: string): number {
  const day = (moment: Date) => getDateInTimeZone({ date: moment, timeZone }).getTime();

  return Math.round((day(new Date()) - day(date)) / MS_PER_DAY);
}

function describeLastStudy(endedAt: Date | null | undefined, timeZone: string): string {
  if (!endedAt) {
    return "hasn't studied yet";
  }

  const days = daysSince(endedAt, timeZone);

  if (days === 0) {
    return "last studied today";
  }

  return days === 1 ? "last studied yesterday" : `last studied ${days} days ago`;
}

async function describePersona({
  email,
  goalId,
  opening,
}: Pick<Awaited<ReturnType<typeof createPersona>>, "email" | "goalId" | "opening">) {
  const goal = await prisma.goal.findUniqueOrThrow({
    include: { user: true },
    where: { id: goalId },
  });

  const [plus, lastStudy] = await Promise.all([
    hasPlus(goal.userId),
    prisma.learningEvent.findFirst({
      orderBy: { endedAt: "desc" },
      where: { endedAt: { not: null }, userId: goal.userId },
    }),
  ]);

  const timeZone = goal.timezone ?? "UTC";
  const mailbox = process.env.MAILBOX_URL ? new URL(process.env.MAILBOX_URL).origin : null;

  const route =
    opening &&
    {
      "call-result": "conversation",
      "lesson-writing": "learn",
      "mock-answered": "mock",
      "mock-in-progress": "mock",
      "mock-ready": "challenge",
      "plan-building": "start",
    }[opening.kind];

  const path = route && opening ? `/${route}/${opening.id}` : "";
  const url = getMainPageUrl({ locale: goal.language, path });
  const simulated = opening?.kind === "plan-building";

  const capture =
    simulated && `pnpm pr:capture after ${new URL(url).pathname} --email ${email} --wait`;

  const writing = opening?.kind === "lesson-writing" && [
    "Its writing starts as the learner's own start does. With paid AI on, it writes the lesson and opens it when done. With the API on ZOONK_NO_AI_SPEND=hold it stays in progress until you finish it:",
    `  pnpm dev:persona --finish-writing ${opening.id}`,
    "The wait shows the lessons to try only on a learner's first lesson: add --day 1.",
  ];

  return [
    `${goal.user.name}: ${goal.title} (${goal.kind}), ${plus ? "Plus" : "Free"}, ${timeZone}, ${goal.language}`,
    `Today is day ${daysSince(goal.createdAt, timeZone) + 1} of the plan; ${describeLastStudy(lastStudy?.endedAt, timeZone)}.`,
    "",
    "Sign in",
    `  Open   ${getMainPageUrl({ locale: goal.language, path: "/login" })}`,
    `  Email  ${email}`,
    `  Code   the newest message in the dev mailbox${mailbox ? `, ${mailbox}` : ""}`,
    simulated
      ? "To see the simulated wait on the real page, use this capture command."
      : `Then open ${url}`,
    ...(capture ? [`  ${capture}`] : []),
    ...(writing || []),
    "",
    "Remove it with every other test learner: pnpm dev:remove-test-learners --yes",
  ].join("\n");
}

function describeClone({ from, movedDays }: { from: string; movedDays: number }): string {
  if (movedDays === 0) {
    return `Copied from ${from}.`;
  }

  const days = Math.abs(movedDays) === 1 ? "1 day" : `${Math.abs(movedDays)} days`;
  const direction = movedDays > 0 ? "later" : "earlier";

  return `Copied from ${from}, with every date ${days} ${direction}: the goal's date and the weekdays it studies moved too.`;
}

async function writePersona() {
  const refusal = getTestLearnerRefusal();

  if (refusal) {
    throw new Error(`Refusing to write a persona: ${refusal}`);
  }

  const parsed = parseRequest();

  if (parsed.kind === "finish") {
    await finishSeededLessonWriting(parsed.lessonId);
    logInfo("Written: the page waiting on it opens the lesson within a few seconds.");
    return;
  }

  if (parsed.kind === "seeded") {
    const persona = await createPersona(parsed.request);
    logInfo(await describePersona(persona));

    if (persona.opening?.kind === "lesson-writing") {
      await startPersonaWriting({ email: persona.email, lessonId: persona.opening.id });
      logInfo("Writing started.");
    }

    return;
  }

  const { email, goalId, movedDays } = await clonePersona(parsed.request);
  const description = await describePersona({ email, goalId });

  logInfo(`${describeClone({ from: parsed.request.from, movedDays })}\n${description}`);
}

try {
  await writePersona();
} catch (error) {
  reportFailure("Persona copy failed", { details: error instanceof Error ? error.message : error });
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
