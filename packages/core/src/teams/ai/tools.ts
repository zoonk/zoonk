import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { z } from "zod";
import {
  type CapabilityRefusal,
  defineCapability,
} from "../../brands/capabilities/define-capability";
import { type CompanyEditor } from "../../companies/get-company-editor";
import { listSituations } from "../../practice/situations";
import { type TeamsRead } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { listDocuments } from "../documents/list-documents";
import { seeBill } from "../money/see-bill";
import { listRequired } from "../required/list-required";
import { seeProgress } from "../results/see-progress";
import { seeResults } from "../results/see-results";
import { getTeamsUrl } from "../teams-url";
import { listPoints } from "../trainings/list-points";
import { listTrainings } from "../trainings/list-trainings";
import { seeTraining } from "../trainings/see-training";
import { billTextSchema, toBillText } from "./_utils/bill-text";
import { suggestLessonWords } from "./lesson-words";
import { nameCourse } from "./name-course";
import { askForTeam, getRequest, withdrawRequest } from "./request-tools";
import { seeWorkplace } from "./see-workplace";

const products = ["teams"] as const;

const daySchema = z.iso.date();

/** For a person's eyes: to an AI it's two long addresses in each row. */
const NO_PICTURE = { picture: true } as const;
const NO_FACE = { ...NO_PICTURE, person: true, says: true, starts: true } as const;

/** An AI is told how a course goes, and never by whom. */
const NO_PEOPLE = { dueTogetherOn: true, teams: true, toRemind: true, who: true } as const;

const editionSchema = seeTraining.output.shape.editions.element;
const lessonsSchema = z.array(editionSchema.shape.lessons.element.omit(NO_PICTURE));
const editionsSchema = z.array(editionSchema.extend({ lessons: lessonsSchema }));

const practiceSchema = seeTraining.output.shape.situation
  .unwrap()
  .omit({ ...NO_PICTURE, person: true });

const REFUSALS = {
  forbidden: "This person's role at the company doesn't open that.",
  notFound: "Nothing of this company has that id.",
} as const;

async function ask<Input extends z.ZodObject, Output extends z.ZodType>(
  capability: TeamsRead<Input, Output>,
  { organizationId }: CompanyEditor,
  sent: z.input<Input>,
): Promise<CapabilityRefusal | { data: z.output<Output>; status: "ok" }> {
  const answer = await runTeamsCapability({ capability, company: organizationId, sent });

  if (answer.status === "ready") {
    return { data: capability.output.parse(answer.data), status: "ok" };
  }

  if (answer.status === "invalid") {
    return answer;
  }

  return answer.status === "forbidden"
    ? { message: REFUSALS.forbidden, status: "invalid" }
    : { message: REFUSALS.notFound, status: "notFound" };
}

const getWorkplace = defineCapability({
  command: "show",
  description:
    "The company this connection works for: what it does, its teams with their ids and how many people, the words it uses and avoids, and how much waits for a person's yes. Start here. Nobody's name is ever here: ask for teams, never for people.",
  effect: "read",
  input: seeWorkplace.input,
  name: "get_workplace",
  open: true,
  output: seeWorkplace.output,
  path: "/workplace",
  products,
  role: "member",
  run: (actor) => ask(seeWorkplace, actor, {}),
  summary: "Your company, its teams and how many people",
  title: "Company",
});

const getTrainings = defineCapability({
  command: "trainings",
  description:
    "Every course the company's people can be given, drafts included, and how much of each is still open. `courses` come from list_courses; a training is a course in each of its languages, and it's what people get.",
  effect: "read",
  input: listTrainings.input,
  name: "list_trainings",
  open: true,
  output: z.object({ trainings: z.array(listTrainings.output.element.omit(NO_PICTURE)) }),
  path: "/trainings",
  products,
  role: "member",
  run: async (actor) => {
    const answer = await ask(listTrainings, actor, {});
    return answer.status === "ok" ? { data: { trainings: answer.data }, status: "ok" } : answer;
  },
  summary: "The courses your team can take",
  title: "Trainings",
});

function toProgressText({
  dueOn,
  dueTogetherOn: _dueTogetherOn,
  keeper,
  news,
  teams: _teams,
  toRemind: _toRemind,
  today,
  who: _who,
  ...progress
}: z.output<typeof seeProgress.output>) {
  return {
    ...progress,
    dueOn: dueOn && toIsoDay(dueOn),
    keeper: keeper && { canSay: keeper.canSay, id: keeper.id, name: keeper.name },
    news: news && { ...news, on: toIsoDay(news.on) },
    today: toIsoDay(today),
  };
}

const getTraining = defineCapability({
  command: "training",
  description:
    "One training: its courseId in each language, its lessons, its documents and what stands between it and a person's yes. How it goes is counted for the whole company or the teams this person leads, never by name: peopleAt is where the person sees who finished. What one person answered or got wrong is only theirs to see: nobody at the company can, in Zoonk either. progress.done counts who has nothing left to do: a course that comes back opens again while the last time still counts, so list_required can say more are done.",
  effect: "read",
  input: seeTraining.input,
  name: "get_training",
  open: true,
  output: z.object({
    peopleAt: z
      .url()
      .nullable()
      .describe("The page with who finished, for the person to open. null: it isn't theirs to see"),
    progress: seeProgress.output
      .omit({ ...NO_PICTURE, ...NO_PEOPLE })
      .extend({
        dueOn: daySchema
          .nullable()
          .describe("The first day anybody left was given, which can have passed"),
        keeper: seeProgress.output.shape.keeper.unwrap().omit({ look: true }).nullable(),
        news: seeProgress.output.shape.news.unwrap().extend({ on: daySchema }).nullable(),
        today: daySchema,
      })
      .nullable(),
    training: seeTraining.output
      .omit(NO_PICTURE)
      .extend({ editions: editionsSchema, situation: practiceSchema.nullable(), today: daySchema }),
  }),
  path: "/trainings/{trainingId}",
  products,
  role: "member",
  run: async (actor, { trainingId }) => {
    const [training, progress] = await Promise.all([
      ask(seeTraining, actor, { trainingId }),
      ask(seeProgress, actor, { trainingId }),
    ]);

    if (training.status !== "ok") {
      return training;
    }

    return {
      data: {
        peopleAt:
          progress.status === "ok" ? getTeamsUrl(`/c/${actor.slug}/courses/${trainingId}`) : null,
        // Whoever only writes sees nobody's progress, and neither does their AI.
        progress: progress.status === "ok" ? toProgressText(progress.data) : null,
        training: { ...training.data, today: toIsoDay(training.data.today) },
      },
      status: "ok",
    };
  },
  summary: "One course, and how it goes",
  title: "Training",
});

const getPoints = defineCapability({
  command: "training points",
  description:
    "Every rule a course's documents hold, in their own words and with the page, and whether a lesson teaches it. An `open` one is missing: a person adds it or leaves it out, and until then nobody can be given the course.",
  effect: "read",
  input: listPoints.input,
  name: "list_points",
  open: true,
  output: listPoints.output,
  path: "/trainings/{trainingId}/points",
  products,
  role: "member",
  run: (actor, input) => ask(listPoints, actor, input),
  summary: "What a course's documents say, and what it leaves out",
  title: "What's left out",
});

const getWorkDocuments = defineCapability({
  command: "documents",
  description:
    "The files, sites and folders the company's courses are written from, and which courses each one has. A course reads only the ones a person picked for it.",
  effect: "read",
  input: listDocuments.input,
  name: "list_work_documents",
  open: true,
  output: z.object({ documents: listDocuments.output }),
  path: "/work-documents",
  products,
  role: "member",
  run: async (actor) => {
    const answer = await ask(listDocuments, actor, {});
    return answer.status === "ok" ? { data: { documents: answer.data }, status: "ok" } : answer;
  },
  summary: "The documents your courses come from",
  title: "Documents",
});

const getSituations = defineCapability({
  command: "situations",
  description:
    "The conversations this company's people can practice, and the ready ones it doesn't use yet.",
  effect: "read",
  input: listSituations.input,
  name: "list_situations",
  open: true,
  output: listSituations.output.extend({
    ready: z.array(listSituations.output.shape.ready.element.omit(NO_FACE)),
    yours: z.array(listSituations.output.shape.yours.element.omit(NO_FACE)),
  }),
  path: "/situations",
  products,
  role: "member",
  run: (actor) => ask(listSituations, actor, {}),
  summary: "The conversations your team practices",
  title: "Situations",
});

const getRequired = defineCapability({
  command: "required",
  description: "What a law or the company's own date asks people to do, and how much is done.",
  effect: "read",
  input: listRequired.input,
  name: "list_required",
  open: true,
  output: listRequired.output.extend({
    trainings: z.array(listRequired.output.shape.trainings.element.omit(NO_PICTURE)),
  }),
  path: "/required",
  products,
  role: "admin",
  run: (actor) => ask(listRequired, actor, {}),
  summary: "What's required, and how much is done",
  title: "Required",
});

const getResults = defineCapability({
  command: "results",
  description:
    "What each team knows and what's hard for it, by subject, and how many people learned something this month. Only for five people or more, so it says nothing of anybody. No rows means there's nothing to say yet, never that all is well.",
  effect: "read",
  input: seeResults.input,
  name: "get_results",
  open: true,
  // A practice counts two people as it counts twenty, and this says nothing of so few.
  output: seeResults.output
    .omit({ openedOn: true, practices: true })
    .extend({
      rows: z
        .array(seeResults.output.shape.rows.element.omit(NO_PICTURE))
        .describe("Empty while there's nothing to say yet, which never means that all is well"),
      today: daySchema,
    }),
  path: "/results",
  products,
  role: "admin",
  run: async (actor) => {
    const answer = await ask(seeResults, actor, {});

    if (answer.status !== "ok") {
      return answer;
    }

    const { learned, minutes, rows, teams, toGo, today } = answer.data;
    return { data: { learned, minutes, rows, teams, toGo, today: toIsoDay(today) }, status: "ok" };
  },
  summary: "What each team knows and what's hard",
  title: "Results",
});

const getTeamBill = defineCapability({
  command: "bill",
  description:
    "What the company pays this month: its people and the AI it used. people.count is who's there today, and people.cents counts each person's days, whoever left this month too, so it's rarely a round number of people. offerCents is what one person costs a new company today. An owner changes the plan and the limit in Zoonk; no tool does.",
  effect: "read",
  input: seeBill.input,
  name: "get_team_bill",
  open: true,
  output: billTextSchema,
  path: "/team-bill",
  products,
  role: "owner",
  run: async (actor) => {
    const answer = await ask(seeBill, actor, {});
    return answer.status === "ok" ? { data: toBillText(answer.data), status: "ok" } : answer;
  },
  summary: "What you pay for your team",
  title: "Bill",
});

export const TEAMS_TOOLS = [
  getWorkplace,
  getTrainings,
  getTraining,
  getPoints,
  getWorkDocuments,
  getSituations,
  getRequired,
  getResults,
  getTeamBill,
  nameCourse,
  suggestLessonWords,
  askForTeam,
  getRequest,
  withdrawRequest,
] as const;
