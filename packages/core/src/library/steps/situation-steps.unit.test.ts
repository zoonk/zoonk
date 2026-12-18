import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { describe, expect, it } from "vitest";
import { type DrawnLesson, type DrawnScreen } from "../quality/drawn-screens";
import { safeParseStepContent } from "./contract/step-contract";
import {
  getDecisionProblems,
  linkSituationSteps,
  resolveWayBacks,
  toFallbackGuess,
  toStoredLinks,
} from "./situation-steps";
import { type ConvertedScreen, toStepContent } from "./written-screens";

type Decision = Extract<DrawnScreen, { kind: "decision" }>;

const RULE = "O corte por falta de pagamento não pode começar na sexta-feira.";

function context(): DrawnScreen {
  return {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text: `Um aviso de corte diz o motivo, o aviso e o dia. ${RULE}`,
    title: "O aviso de corte",
    visual: null,
  };
}

function decision(quote = RULE): Decision {
  const consequence = (text: string) => ({
    kind: "quoted" as const,
    quote: { limit: "decide só o dia", quote, screen: 1, source: "Lei 8.987/1995, art. 6º, § 4º" },
    text,
  });

  return {
    context: "| Motivo | Dia |\n| --- | --- |\n| Conta em atraso | Sexta |",
    image: null,
    instruction: "Revise o aviso de Marília. A sexta precisa mudar?",
    kind: "decision",
    options: [
      { consequence: consequence("Vale para o dia marcado."), isSound: true, text: "Mudar o dia" },
      { consequence: consequence("Vale também aqui."), isSound: false, text: "Manter a sexta" },
    ],
    visual: null,
  };
}

function lessonOf(screens: DrawnScreen[]): DrawnLesson {
  return { screens, summary: { ideas: [], shape: "hub" } };
}

function specOf(kinds: LessonSpec["screens"][number]["kind"][], decisions: (number | null)[]) {
  return {
    canDo: "",
    description: "",
    estimatedMinutes: 3,
    screens: kinds.map((kind, index) => ({
      activityTemplate: null,
      brief: "",
      decision: decisions[index] ?? null,
      kind,
      skills: [0],
      visual: null,
      visualKind: "none" as const,
    })),
    skills: [],
    title: "",
  } satisfies LessonSpec;
}

function problemsOf(screen: Decision) {
  return getDecisionProblems({ lesson: lessonOf([context(), screen]), quotedOnly: true, screen });
}

describe(getDecisionProblems, () => {
  it("accepts a decision whose quoted consequences are sentences of the lesson", () => {
    const screen = decision();
    const lesson = lessonOf([context(), screen]);

    expect(getDecisionProblems({ lesson, quotedOnly: true, screen })).toStrictEqual([]);
  });

  it("rejects a quote the lesson never says, a second sound move and an unquoted consequence on official sources", () => {
    const misquoted = decision("O corte nunca pode acontecer.");

    const twoSound = {
      ...decision(),
      options: decision().options.map((option) => ({ ...option, isSound: true })),
    };

    const computed = {
      ...decision(),
      options: decision().options.map((option) => ({
        ...option,
        consequence: { ...option.consequence, kind: "computed" as const, quote: null },
      })),
    };

    expect(problemsOf(misquoted)).toHaveLength(2);
    expect(problemsOf(twoSound)).toHaveLength(1);
    expect(problemsOf(computed)).toHaveLength(2);
  });
});

describe(toFallbackGuess, () => {
  it("keeps the move as a guess whose reveal is the sound move's consequence", () => {
    expect(toFallbackGuess(decision())).toMatchObject({
      kind: "hookGuess",
      options: [
        { isCorrect: true, text: "Mudar o dia" },
        { isCorrect: false, text: "Manter a sexta" },
      ],
      question: "Revise o aviso de Marília. A sexta precisa mudar?",
      reveal: "Vale para o dia marcado.",
    });
  });
});

describe(resolveWayBacks, () => {
  it("writes a way back as its decision with the way back's instruction", () => {
    const lesson = lessonOf([
      context(),
      decision(),
      { instruction: "Troque só o dia.", kind: "wayBack" },
    ]);

    const resolved = resolveWayBacks({
      lesson,
      spec: specOf(["explanation", "decision", "wayBack"], [null, null, 1]),
    });

    expect(resolved.screens[2]).toStrictEqual({ ...decision(), instruction: "Troque só o dia." });
  });
});

function shown(content: object): ConvertedScreen {
  return { content, kind: "explanation", mathItem: null, ok: true };
}

function linkRule(kinds: LessonSpec["screens"][number]["kind"][]) {
  const spec = specOf(kinds, []);

  const screens = spec.screens.map((screen) =>
    screen.kind === "activity" ? { ...screen, activityTemplate: "slots" } : screen,
  );

  const linked = linkSituationSteps({
    screens: kinds.map(() => shown({})),
    spec: { ...spec, screens },
  });

  const rule = linked.at(-1);
  return rule?.ok ? rule.content : null;
}

describe(linkSituationSteps, () => {
  it("marks the decision and its way back as unscored and links each explanation to its decision", () => {
    const linked = linkSituationSteps({
      screens: [shown({}), shown({}), shown({}), shown({})],
      spec: specOf(["explanation", "decision", "workedExample", "wayBack"], [null, null, 1, 1]),
    });

    expect(linked.map((screen) => (screen.ok ? screen.content : null))).toStrictEqual([
      {},
      { situation: {} },
      { explains: 1 },
      { situation: { replays: 1 } },
    ]);
  });

  it("marks the learner's own rule as unscored only in a lesson with a decision", () => {
    expect(linkRule(["explanation", "decision", "activity"])).toStrictEqual({ situation: {} });
    expect(linkRule(["explanation", "activity"])).toStrictEqual({});
  });

  it("stores a decision and its way back as guess steps the step contract accepts", () => {
    const wayBack: DrawnScreen = { instruction: "Mude uma coisa e compare.", kind: "wayBack" };
    const spec = specOf(["explanation", "decision", "wayBack"], [null, null, 1]);
    const lesson = resolveWayBacks({ lesson: lessonOf([context(), decision(), wayBack]), spec });

    const linked = linkSituationSteps({
      screens: lesson.screens.map((screen) =>
        toStepContent(screen, { allowImage: false, language: "pt" }),
      ),
      spec,
    });

    const [, decided, wentBack] = linked.map((screen) =>
      screen.ok ? safeParseStepContent("hook", screen.content) : null,
    );

    expect(decided?.data).toMatchObject({
      context: expect.stringContaining("Conta em atraso"),
      options: expect.arrayContaining([
        expect.objectContaining({
          consequence: expect.objectContaining({
            kind: "quoted",
            quote: { limit: "decide só o dia", source: expect.any(String), text: RULE },
          }),
        }),
      ]),
      situation: {},
    });

    expect(wentBack?.data).toMatchObject({
      question: "Mude uma coisa e compare.",
      situation: { replays: 1 },
    });
  });

  it("drops a way back whose decision can't be shown", () => {
    const linked = linkSituationSteps({
      screens: [shown({}), { ok: false, problems: ["broken"] }, shown({}), shown({})],
      spec: specOf(["explanation", "decision", "explanation", "wayBack"], [null, null, 1, 1]),
    });

    expect(linked[2]).toStrictEqual(shown({}));
    expect(linked[3]?.ok).toBe(false);
  });
});

describe(toStoredLinks, () => {
  it("points links at the positions steps are saved at and drops links to unsaved steps", () => {
    const positions = [0, null, 1, 2];

    expect(toStoredLinks({ content: { explains: 2 }, positions })).toStrictEqual({ explains: 1 });
    expect(toStoredLinks({ content: { explains: 1 }, positions })).toStrictEqual({});

    expect(toStoredLinks({ content: { situation: { replays: 3 } }, positions })).toStrictEqual({
      situation: { replays: 2 },
    });
  });
});
