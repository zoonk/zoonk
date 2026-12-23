import "server-only";
import { type LessonTutorSuggestion } from "@zoonk/core/lesson-questions/contract";
import {
  type TeachingChangeView,
  type TutorFigureView,
} from "@zoonk/core/lesson-questions/teaching-change-contract";
import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { PROFILE_CONTENT } from "@zoonk/core/profile/questions/profile-options";
import { type ProfileQuestionsView } from "@zoonk/core/profile/questions/profile-question-contract";
import { PROFILE_QUESTIONS } from "@zoonk/core/profile/questions/profile-question-rules";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type ExampleTutorAnswers } from "@zoonk/player/questions/example-tutor";
import { wordTutorSuggestions } from "@zoonk/player/questions/tutor-suggestion-words";
import { type SupportedLocale, getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { type DemoTutorAnswers, TOWN } from "./demo-exam-lesson";
import { getWayTurn } from "./demo-tutor-way";

/** A finished question and answer in the buddy's conversation; a proposed change rides on an answer. */
type DemoTutorTurn = {
  answer: string;
  figure?: TutorFigureView;
  planChange: PlanChangeView | null;
  question: string;
  teachingChange?: TeachingChangeView;
};

export type DemoTutorStory = { greeting: string; turns: readonly DemoTutorTurn[] };

const ASKED_AT = "2026-11-18T18:30:00.000Z";

const NUMBERS = { added: 5, class: 20 };

type Asked = "another" | "customers" | "light" | "practice" | "rows" | "sql" | "way" | "why";

/**
 * One learner on their percent change lesson (why it works, another example, more practice, a
 * drawing instead), one on a lesson about light, one on row reduction, one on SQL and one starting
 * a business.
 */
export async function getTutorStory(asked: Asked): Promise<DemoTutorStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const number = new Intl.NumberFormat(getFormattingLocale(locale));
  const percent = new Intl.NumberFormat(getFormattingLocale(locale), { style: "percent" });
  const share = NUMBERS.added / NUMBERS.class;

  const greeting = t({
    description:
      "The study buddy's greeting at the top of an example conversation on a public page.",
    message: "Hi! Ask me anything about what you’re studying.",
  });

  if (asked === "way") {
    return { greeting, turns: [{ ...(await getWayTurn()), planChange: null }] };
  }

  const turns: Record<typeof asked, DemoTutorTurn> = {
    another: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there. Markdown is allowed.",
        message:
          "Sure. A class has {start} students and {added} more join. The change is {added}, and it started at {start}: {added} ÷ {start} = {share}. The class grew **{percent}**.",
        values: {
          added: number.format(NUMBERS.added),
          percent: percent.format(share),
          share: number.format(share),
          start: number.format(NUMBERS.class),
        },
      }),
      planChange: null,
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "Can you give me another example?",
      }),
    },
    customers: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there. Markdown is allowed.",
        message:
          "Start with the people who already trust you: friends, neighbors and past coworkers. Ask five of them **who they know** that has the problem you solve. Those first conversations teach you more than any ad.",
      }),
      planChange: null,
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "I bake cakes at home. How do I find my first customers?",
      }),
    },
    light: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there, beside a lesson asking whether light is a wave or a particle. Markdown is allowed.",
        message:
          "Sure. Electrons do it too. Send them through two slits one at a time, and each lands as a single dot, like a particle. After thousands, the dots form **stripes**, the way waves do.",
      }),
      planChange: null,
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "Can you give me another example?",
      }),
    },
    practice: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there. Markdown is allowed.",
        message:
          "Good idea. I can give percentages more room in your plan, with more practice on them.",
      }),
      planChange: {
        canApply: true,
        canUndo: false,
        createdAt: ASKED_AT,
        effect: null,
        examDocument: "notice",
        id: "00000000-0000-4000-8000-0000000000c3",
        kind: "edited",
        lessonsKnown: 0,
        officialDate: null,
        operations: [
          {
            areas: [
              t({
                description:
                  "A subject of an example study plan that the study buddy offers to focus on, on a public page.",
                message: "Percentages",
              }),
            ],
            kind: "focusAreas",
          },
        ],
        quote: null,
        reason: null,
        source: "planEdit",
        status: "proposed",
      },
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "I keep mixing up percentages. Can I practice them more?",
      }),
    },
    rows: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there, beside a linear algebra lesson on row reduction. Markdown is allowed.",
        message:
          "Because each row is one equation. Swapping two only changes the order you write them in, so the equations, and **their solutions**, stay the same.",
      }),
      planChange: null,
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "Why can I swap two rows?",
      }),
    },
    sql: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there, beside an SQL lesson on joining two tables. Keep the SQL as written. Markdown is allowed.",
        message:
          "Sure. Say you have `books` and `authors`. `JOIN authors ON authors.id = books.author_id` puts **each book’s author** next to its title.",
      }),
      planChange: null,
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "Can you give me another example?",
      }),
    },
    why: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there. Markdown is allowed.",
        message:
          "Because a percent change compares the change with **where it started**. The town grew by {grown} people from {start}, so {grown} ÷ {start} = {share}, which is {percent}.",
        values: {
          grown: number.format(TOWN.change),
          percent: percent.format(TOWN.change / TOWN.before),
          share: number.format(TOWN.change / TOWN.before),
          start: number.format(TOWN.before),
        },
      }),
      planChange: null,
      question: t({
        description: "An example question a learner asks the study buddy, on a public page.",
        message: "Why do we divide by where it started?",
      }),
    },
  };

  return { greeting, turns: [turns[asked]] };
}

/** The buddy beside an example lesson: the questions it suggests, and what it answers to each. */
export type DemoLessonTutor = {
  answers: ExampleTutorAnswers;
  suggestions: LessonTutorSuggestion[];
};

export async function getLessonTutor(answers: DemoTutorAnswers): Promise<DemoLessonTutor> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return {
    answers: {
      suggestions: answers,
      typed: t({
        description:
          "The study buddy's answer when a visitor types their own question beside an example lesson on a public page, where it can only answer the questions it suggests.",
        message:
          "This lesson is an example, so here I can only answer the questions I suggest. In your own lessons, ask me anything about what’s on your screen.",
      }),
    },
    suggestions: await wordTutorSuggestions(locale),
  };
}

export type DemoAboutYou = { memory: MemoryView; view: ProfileQuestionsView };

const PICKS: Partial<Record<ProfileQuestionsView["questions"][number]["id"], string>> = {
  activities: "cook",
  play: "boardGames",
  read: "business",
  tools: "excel",
  watch: "documentaries",
  work: "work",
};

function getAnswers(locale: SupportedLocale): ProfileQuestionsView {
  return {
    memoryEnabled: true,
    questions: PROFILE_QUESTIONS.map((id) => {
      const pick = PICKS[id];
      const label = pick && PROFILE_CONTENT[locale].options[id][pick]?.label;

      return {
        id,
        options: pick && label ? [{ description: null, id: pick, label }] : [],
        saved: { picks: label ? [pick] : [], studies: [], text: "" },
        status: label ? "answered" : null,
        version: 1,
      };
    }),
  };
}

/** What the buddy knows about the same learner, as their About you page lists it. */
export async function getMemoryStory(): Promise<DemoAboutYou> {
  const t = await getExtracted("marketing");
  const at = new Date(ASKED_AT);

  const fact = (
    id: string,
    category: MemoryView["facts"][number]["category"],
    statement: string,
  ) => ({
    category,
    confidence: null,
    createdAt: at,
    expiresAt: null,
    id: `00000000-0000-4000-8000-00000000010${id}`,
    origin: "said" as const,
    sensitive: false,
    source: null,
    statement,
    updatedAt: at,
  });

  return {
    memory: {
      enabled: true,
      facts: [
        fact(
          "1",
          "goals",
          t({
            description:
              "Something the study buddy remembers about an example learner, on a public page.",
            message: "Wants to study a little every evening after work",
          }),
        ),
        fact(
          "2",
          "learning",
          t({
            description:
              "Something the study buddy remembers about an example learner, on a public page.",
            message: "Understands faster with a worked example first",
          }),
        ),
        fact(
          "3",
          "learning",
          t({
            description:
              "Something the study buddy remembers about an example learner, on a public page.",
            message: "Mixes up percent change and percentage points",
          }),
        ),
        fact(
          "4",
          "preferences",
          t({
            description:
              "Something the study buddy remembers about an example learner, on a public page.",
            message: "Likes examples about money and shopping",
          }),
        ),
      ],
    },
    view: getAnswers(await getAppLocale()),
  };
}
