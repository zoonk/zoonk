import {
  type MemoryFact,
  type ProfileQuestion,
  type TransactionClient,
  type UserLearningProfile,
  and,
  jsonAt,
  listOf,
  prisma,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { normalizeProfileAnswer, reconcileToolAnswer } from "../profile-answer-normalization";
import { normalizeProfileFavorites, splitProfileFavorites } from "../profile-favorites";
import {
  type ProfileAnswerInput,
  type ProfileQuestionView,
  profileAnswerInputSchema,
} from "../profile-question-contract";
import {
  PROFILE_QUESTIONS,
  PROFILE_QUESTION_VERSIONS,
  getProfileSteps,
  getUnansweredProfileQuestions,
} from "../profile-question-rules";
import { getProfileQuestionOptions } from "./profile-question-options";

export async function loadProfileQuestionState({
  userId,
  client = prisma,
  profile,
}: {
  userId: string;
  client?: TransactionClient;
  profile?: Promise<UserLearningProfile | null>;
}) {
  const [answers, facts, conditions, learningProfile, supportSaying] = await Promise.all([
    client.orm.public.ProfileAnswer.where({ userId }).all(),
    client.orm.public.MemoryFact.where((row, tools) =>
      and(
        jsonAt(tools, row.sourceRef, ["kind"]).eq("profile"),
        row.status.eq("active"),
        row.userId.eq(userId),
      ),
    )
      .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()])
      .all(),
    client.orm.public.LearnerCondition.where({ userId })
      .orderBy((row) => row.condition.asc())
      .all(),
    profile ?? client.orm.public.UserLearningProfile.where({ userId }).first(),
    client.orm.public.LearnerSaying.where({
      removedAt: null,
      source: "onboarding",
      sourceRef: "learningSupport",
      userId,
    })
      .select("text")
      .first(),
  ]);

  return {
    answers,
    conditions,
    facts,
    profile: learningProfile,
    supportSaying: supportSaying?.text ?? null,
  };
}
export type ProfileQuestionState = Awaited<ReturnType<typeof loadProfileQuestionState>>;

export const NO_PROFILE_ANSWERS: ProfileQuestionState = {
  answers: [],
  conditions: [],
  facts: [],
  profile: null,
  supportSaying: null,
};

export function getQuestionFacts({
  facts,
  question,
}: {
  facts: MemoryFact[];
  question: ProfileQuestion;
}): MemoryFact[] {
  return facts.filter((fact) => isJsonObject(fact.sourceRef) && fact.sourceRef.id === question);
}

function readFactAnswer(fact: MemoryFact): Record<string, unknown> {
  return isJsonObject(fact.profileAnswer) ? fact.profileAnswer : {};
}

export function savedProfileAnswer({
  state,
  question,
}: {
  state: ProfileQuestionState;
  question: ProfileQuestion;
}): ProfileAnswerInput {
  const facts = getQuestionFacts({ facts: state.facts, question });
  const first = facts[0] ? readFactAnswer(facts[0]) : {};

  const declined =
    state.answers.find((answer) => answer.question === question)?.outcome === "declined";

  const parsed = profileAnswerInputSchema.parse({
    answer: questionAnswer({ declined, facts, first, question, state }),
    question,
  });

  return normalizeProfileAnswer(parsed);
}

function settingsAnswer({
  state,
  question,
  declined,
}: {
  state: ProfileQuestionState;
  question: "conditions" | "learningSupport" | "addressForm";
  declined: boolean;
}): Record<string, unknown> {
  switch (question) {
    case "conditions":
      return {
        conditions: state.conditions.map(({ condition, note }) => ({ condition, note })),
        consented: true,
        declined,
      };
    case "learningSupport":
      return { declined, text: state.supportSaying };
    case "addressForm":
      return { declined, form: state.profile?.addressForm ?? null };
    default:
      return question satisfies never;
  }
}

function questionAnswer({
  state,
  question,
  facts,
  first,
  declined,
}: {
  state: ProfileQuestionState;
  question: ProfileQuestion;
  facts: MemoryFact[];
  first: Record<string, unknown>;
  declined: boolean;
}): Record<string, unknown> {
  switch (question) {
    case "conditions":
    case "learningSupport":
    case "addressForm":
      return settingsAnswer({ declined, question, state });
    case "studies":
      return {
        declined,
        studies: facts.flatMap((fact) => {
          const answer = readFactAnswer(fact);

          return typeof answer.field === "string"
            ? [{ field: answer.field, subject: answer.subject ?? null }]
            : [];
        }),
      };
    case "work":
      return { declined, job: first.job ?? null, status: first.status ?? null };
    case "activities":
    case "listen":
    case "play":
    case "read":
    case "tools":
    case "watch":
      return {
        declined,
        favorites: Array.isArray(first.favorites)
          ? normalizeProfileFavorites(first.favorites.join(","))
          : "",
        picks: first.picks ?? [],
      };
    default:
      return { declined };
  }
}

export function toProfileQuestionView({
  state,
  question,
  locale,
}: {
  state: ProfileQuestionState;
  question: ProfileQuestion;
  locale: SupportedLocale;
}): ProfileQuestionView {
  const input = savedProfileAnswer({ question, state });

  const params = {
    locale,
    question,
    suggestedTools: listOf(state.profile?.suggestedTools ?? null),
  };

  const saved = toSavedView(
    input.question === "tools"
      ? reconcileToolAnswer({ input, locale, options: getProfileQuestionOptions(params) })
      : input,
  );

  const typedNames = new Set(
    question === "tools" ? splitProfileFavorites(saved.text).map((name) => name.toLowerCase()) : [],
  );

  const options = getProfileQuestionOptions({ ...params, picks: saved.picks }).filter(
    ({ label }) => !typedNames.has(label.toLowerCase()),
  );

  return {
    id: question,
    options,
    saved: {
      picks: options.map(({ id }) => id).filter((id) => saved.picks.includes(id)),
      studies: options.flatMap(({ id }) => saved.studies.filter(({ field }) => field === id)),
      text: saved.text,
    },
    status: state.answers.find((answer) => answer.question === question)?.outcome ?? null,
    version: PROFILE_QUESTION_VERSIONS[question],
  };
}

function toSavedView(input: ProfileAnswerInput): ProfileQuestionView["saved"] {
  switch (input.question) {
    case "work":
      return {
        picks: input.answer.status ? [input.answer.status] : [],
        studies: [],
        text: input.answer.job ?? "",
      };
    case "studies":
      return { picks: [], studies: input.answer.studies, text: "" };
    case "conditions":
      return {
        picks: input.answer.conditions.map((item) => item.condition),
        studies: [],
        text: input.answer.conditions.find((item) => item.condition === "other")?.note ?? "",
      };
    case "learningSupport":
      return { picks: [], studies: [], text: input.answer.text ?? "" };
    case "addressForm":
      return { picks: input.answer.form ? [input.answer.form] : [], studies: [], text: "" };
    case "activities":
    case "listen":
    case "play":
    case "read":
    case "tools":
    case "watch":
      return { picks: input.answer.picks, studies: [], text: input.answer.favorites };
    default:
      return { picks: [], studies: [], text: "" };
  }
}

export function toProfileQuestionsView({
  state,
  locale,
}: {
  state: ProfileQuestionState;
  locale: SupportedLocale;
}) {
  return {
    memoryEnabled: state.profile?.memoryEnabled ?? true,
    questions: PROFILE_QUESTIONS.map((question) =>
      toProfileQuestionView({ locale, question, state }),
    ),
  };
}

function readAnswered(state: Pick<ProfileQuestionState, "answers" | "profile">) {
  return {
    answered: Object.fromEntries(state.answers.map((answer) => [answer.question, answer.version])),
    memoryEnabled: state.profile?.memoryEnabled ?? true,
  };
}

export function getStateProfileSteps({
  goal,
  state,
}: {
  goal: Parameters<typeof getProfileSteps>[0]["goal"];
  state: ProfileQuestionState;
}) {
  return getProfileSteps({ ...readAnswered(state), goal });
}

export function getNextProfileQuestion({
  goal,
  state,
}: {
  goal: Parameters<typeof getUnansweredProfileQuestions>[0]["goal"];
  state: ProfileQuestionState;
}): ProfileQuestion | null {
  return getUnansweredProfileQuestions({ ...readAnswered(state), goal })[0] ?? null;
}
