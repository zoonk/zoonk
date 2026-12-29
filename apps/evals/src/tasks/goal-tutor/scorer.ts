import { type TaskCodeChecks } from "@/lib/types";
import { type PlanChangeRequest } from "@zoonk/ai/tasks/tutor/plan-change-requests";
import z from "zod";

/** What a learner's words ask of a plan, for the cases code can check. */
export type ExpectedPlanChange = {
  /** Null when the message asks for no change at all. */
  kind: PlanChangeRequest["kind"] | null;
  /** The chapters that give what was asked: whatever goes next is one of these. */
  next?: string[];
  /** The chapters the answer may offer as a further step: it names one of these. */
  offers?: string[];
  /** The chapter that waits or leaves. */
  putOff?: { title: string; to: ("later" | "out")[] };
};

const outputSchema = z.object({ answer: z.string(), proposedChange: z.string().nullable() });

const movesSchema = z.array(z.object({ title: z.string(), to: z.string() }));

const CHANGE_KIND = /(?:^|; | \| )(?<kind>[a-zA-Z]+)\(/gu;
const CHAPTERS = /chapters=(?<chapters>\[[^\]]*\])/gu;

function readChange(output: string) {
  const { answer, proposedChange } = outputSchema.parse(JSON.parse(output));
  const change = proposedChange ?? "";
  const kinds = [...change.matchAll(CHANGE_KIND)].map((match) => match.groups?.kind);

  const moves = [...change.matchAll(CHAPTERS)].flatMap((match) =>
    movesSchema.parse(JSON.parse(match.groups?.chapters ?? "[]")),
  );

  return { answer, kinds, moves };
}

/** Whether the buddy asked for the change the learner's words mean, and moved the right chapters. */
export const checkPlanChange: TaskCodeChecks<ExpectedPlanChange> = ({ output, testCase }) => {
  if (!testCase.expected) {
    return { passed: 0, problems: [], total: 0 };
  }

  const { kind, next, offers, putOff } = testCase.expected;
  const { answer, kinds, moves } = readChange(output);
  const titlesNext = moves.filter(({ to }) => to === "next").map(({ title }) => title);

  const checks = [
    {
      passes: kind
        ? kinds.length > 0 && kinds.every((asked) => asked === kind)
        : kinds.length === 0,
      problem: `Asked for ${kinds.join(", ") || "nothing"} instead of ${kind ?? "nothing"}`,
    },
    ...(next
      ? [
          {
            passes: titlesNext.length > 0 && titlesNext.every((title) => next.includes(title)),
            problem: `Put ${titlesNext.join(", ") || "nothing"} next instead of ${next.join(" or ")}`,
          },
        ]
      : []),
    ...(offers
      ? [
          {
            passes: offers.some((title) => answer.toLowerCase().includes(title.toLowerCase())),
            problem: `Offered none of ${offers.join(", ")}`,
          },
        ]
      : []),
    ...(putOff
      ? [
          {
            passes: moves.some(
              ({ title, to }) => title === putOff.title && putOff.to.some((place) => place === to),
            ),
            problem: `Left ${putOff.title} where it was`,
          },
        ]
      : []),
  ];

  return {
    passed: checks.filter(({ passes }) => passes).length,
    problems: checks.filter(({ passes }) => !passes).map(({ problem }) => problem),
    total: checks.length,
  };
};
