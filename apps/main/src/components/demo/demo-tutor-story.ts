import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

/** A finished question and answer in the buddy's conversation; a proposed change rides on an answer. */
type DemoTutorTurn = { answer: string; planChange: PlanChangeView | null; question: string };

export type DemoTutorStory = { greeting: string; turns: readonly DemoTutorTurn[] };

const ASKED_AT = "2026-11-18T18:30:00.000Z";

const NUMBERS = { added: 5, class: 20, grown: 10_000, start: 40_000 };

type Asked = "another" | "customers" | "practice" | "why";

/** One learner on their percent change lesson: why it works, another example, more practice. */
export async function getTutorStory(asked: Asked): Promise<DemoTutorStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const number = new Intl.NumberFormat(getFormattingLocale(locale));
  const percent = new Intl.NumberFormat(getFormattingLocale(locale), { style: "percent" });
  const share = NUMBERS.added / NUMBERS.class;

  const greeting = t({
    description:
      "The study buddy's greeting at the top of an example conversation on a public page.",
    message: "Hi! Ask me anything about what you're studying.",
  });

  const turns: Record<Asked, DemoTutorTurn> = {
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
    practice: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there. Markdown is allowed.",
        message:
          "Good idea. I can give percentages more room in your plan, with more practice on them. Tap Apply if you'd like that.",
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
    why: {
      answer: t({
        description:
          "An example answer from the study buddy on a public page, in the conversation shown there. Markdown is allowed.",
        message:
          "Because a percent change compares the change with **where it started**. The town grew by {grown} people from {start}, so {grown} ÷ {start} = {share}, which is {percent}.",
        values: {
          grown: number.format(NUMBERS.grown),
          percent: percent.format(NUMBERS.grown / NUMBERS.start),
          share: number.format(NUMBERS.grown / NUMBERS.start),
          start: number.format(NUMBERS.start),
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

/** What the buddy remembers about the same learner, as their memory page lists it. */
export async function getMemoryStory(): Promise<MemoryView> {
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
  };
}
