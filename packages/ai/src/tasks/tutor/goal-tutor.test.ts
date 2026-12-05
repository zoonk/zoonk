import { generateText, streamText } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGenerateTextResult } from "../_test-utils/generate-text-result";
import { streamOnceAfterOverload } from "../_test-utils/stream-after-overload";
import { TEST_TUTOR_LINKS } from "../_test-utils/tutor-links";
import { type PlanScopeContext } from "../lessons/lesson-question-context";
import { generateGoalTutorAnswer, joinStepTexts, streamGoalTutorAnswer } from "./goal-tutor";
import { LOOKUP_DEADLINE_MS } from "./goal-tutor-lookup";
import { formatGoalTutorPageGuide } from "./goal-tutor-pages";
import { decideFirstStep } from "./goal-tutor-search";
import { SEARCH_DEADLINE_MS } from "./goal-tutor-web-search";
import type * as Ai from "ai";

vi.mock("../_utils/address-form.prompt.md", () => ({
  default:
    "{{#neutral}}Neutral address.{{/neutral}}{{#feminine}}Feminine address.{{/feminine}}{{#masculine}}Masculine address.{{/masculine}}",
}));

vi.mock("server-only", () => ({}));
vi.mock("./learner-needs.prompt.md", () => ({ default: "Learner needs rules." }));
vi.mock("./goal-tutor.prompt.md", () => ({ default: "Tutor every goal." }));
vi.mock("./goal-tutor-exam.prompt.md", () => ({ default: "Read the exam's notice." }));
vi.mock("./goal-tutor-chapter.prompt.md", () => ({ default: "Read the chapter." }));

vi.mock("./goal-tutor-lesson.prompt.md", () => ({
  default:
    "{{#questionScreen}}Don't give the answer away.{{/questionScreen}}{{#teachingScreen}}Answer directly.{{/teachingScreen}}",
}));

vi.mock("../lessons/lesson-screen-rules.prompt.md", () => ({
  default: "{{#guessScreen}}Hint until it's revealed.{{/guessScreen}}Weigh their reasoning.",
}));

vi.mock("./goal-tutor-mock.prompt.md", () => ({ default: "Read the mock's result." }));
vi.mock("./goal-tutor-subject.prompt.md", () => ({ default: "Read the subject." }));
vi.mock("./goal-tutor-item.prompt.md", () => ({ default: "Read the question." }));
vi.mock("./goal-tutor-web-search.prompt.md", () => ({ default: "Search these queries." }));

vi.mock("./goal-tutor-search", () => ({
  decideFirstStep: vi.fn(async () => ({ newGoal: false, search: false })),
}));

vi.mock("../../gateway", () => ({
  zoonkGateway: { tools: { parallelSearch: vi.fn(() => ({})) } },
}));

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof Ai>();
  return { ...actual, generateText: vi.fn(), streamText: vi.fn() };
});

const PAGES = `## The app's pages\n\n${formatGoalTutorPageGuide({ pages: TEST_TUTOR_LINKS.pages, selectedGoal: false })}\n`;

function instructions(goal: string[], screen?: string) {
  return [...goal, PAGES, ...(screen ? [screen] : []), "Neutral address."].join("\n");
}

function planContext(kind: string): PlanScopeContext {
  return {
    catchUp: null,
    challenges: [],
    course: null,
    estimate: { endDate: null, remainingHours: 10 },
    exam: null,
    goal: { cutoff: null, dailyMinutes: 30, kind, target: null, targetDate: null, title: "Goal" },
    language: "en",
    mistakes: [],
    next: [],
    phase: null,
    scope: { kind: "plan" },
    setup: null,
    status: null,
    today: null,
    version: 1,
  };
}

function answer(text: string, staticToolResults: unknown[] = []) {
  const result = createGenerateTextResult(null, "openai/gpt-6-luna");
  const step = { ...result.finalStep, staticToolResults, text, toolCalls: [] };
  return { ...result, steps: [step] } as typeof result;
}

async function getInstructions(
  kind: string,
  screen?: PlanScopeContext["screen"],
): Promise<unknown> {
  vi.mocked(generateText).mockResolvedValueOnce(answer("Sure."));

  const { systemPrompt } = await generateGoalTutorAnswer({
    contextSnapshot: { ...planContext(kind), screen },
    links: TEST_TUTOR_LINKS,
    lookUp: vi.fn(),
    offerAppTool: vi.fn(),
    priorTurns: [],
    proposePlanChange: vi.fn(),
    question: "Why this today?",
  });

  expect(vi.mocked(generateText).mock.lastCall?.[0].instructions).toBe(systemPrompt);
  return systemPrompt;
}

async function firstSteps(decision: { newGoal: boolean; search: boolean }) {
  vi.mocked(decideFirstStep).mockResolvedValueOnce(decision);
  await getInstructions("exam");
  const prepareStep = vi.mocked(generateText).mock.lastCall?.[0].prepareStep;

  return (stepNumber: number, toolNames: string[]) =>
    prepareStep?.({
      stepNumber,
      steps: toolNames.map((toolName) => ({ toolCalls: [{ toolName }] })),
    } as unknown as Parameters<NonNullable<typeof prepareStep>>[0]);
}

async function readPagesPrompt(selectedGoal?: true) {
  const { systemPrompt } = await generateGoalTutorAnswer({
    contextSnapshot: { ...planContext("learn"), ...(selectedGoal && { selectedGoal }) },
    links: TEST_TUTOR_LINKS,
    lookUp: vi.fn(),
    offerAppTool: vi.fn(),
    priorTurns: [],
    proposePlanChange: vi.fn(),
    question: "Where do I see my plan?",
  });

  return systemPrompt;
}

describe(generateGoalTutorAnswer, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps needs out of the recorded prompt version", async () => {
    vi.mocked(generateText).mockResolvedValue(answer("Because."));

    const input = {
      contextSnapshot: planContext("learn"),
      links: TEST_TUTOR_LINKS,
      lookUp: vi.fn(),
      offerAppTool: vi.fn(),
      priorTurns: [],
      proposePlanChange: vi.fn(),
      question: "Why?",
    };

    const ordinary = await generateGoalTutorAnswer(input);

    const personal = await generateGoalTutorAnswer({
      ...input,
      addressForm: "feminine",
      learnerNeeds: { note: null, variants: ["adhd"] },
    });

    expect(personal.systemPrompt).not.toBe(ordinary.systemPrompt);
    expect(personal.provenance.promptVersion).toBe(ordinary.provenance.promptVersion);
  });

  it("keeps needs out of the streamed answer's prompt version", async () => {
    const result = answer("Because.");

    vi.mocked(streamText).mockReturnValue({
      finalStep: Promise.resolve(result.finalStep),
      steps: Promise.resolve(result.steps),
    } as never);

    const input = {
      contextSnapshot: planContext("learn"),
      links: TEST_TUTOR_LINKS,
      lookUp: vi.fn(),
      offerAppTool: vi.fn(),
      priorTurns: [],
      proposePlanChange: vi.fn(),
      question: "Why?",
    };

    const ordinary = streamGoalTutorAnswer(input);

    const personal = streamGoalTutorAnswer({
      ...input,
      addressForm: "feminine",
      learnerNeeds: { note: null, variants: ["adhd"] },
    });

    const [first, second] = await Promise.all([ordinary.provenance, personal.provenance]);
    expect(second.promptVersion).toBe(first.promptVersion);
    const calls = vi.mocked(streamText).mock.calls;
    expect(calls[0]?.[0].instructions).not.toBe(calls[1]?.[0].instructions);
  });

  it("answers when the provider's stream fails after it started", async () => {
    await streamOnceAfterOverload("Because.");

    const { generation } = streamGoalTutorAnswer({
      contextSnapshot: planContext("language"),
      links: TEST_TUTOR_LINKS,
      lookUp: vi.fn(),
      offerAppTool: vi.fn(),
      priorTurns: [],
      proposePlanChange: vi.fn(),
      question: "Why?",
    });

    await generation.consumeStream();
    expect(joinStepTexts(await generation.steps)).toBe("Because.");
  });

  it("adds the exam's instructions only for an exam goal", async () => {
    await expect(getInstructions("exam")).resolves.toBe(
      instructions(["Tutor every goal.", "Read the exam's notice."]),
    );

    await expect(getInstructions("learn")).resolves.toBe(instructions(["Tutor every goal."]));
    await expect(getInstructions("language")).resolves.toBe(instructions(["Tutor every goal."]));
  });

  it("adds a screen's instructions only when the learner asked from that screen", async () => {
    const chapter = { scope: { kind: "chapter" } } as NonNullable<PlanScopeContext["screen"]>;
    const step = { scope: { kind: "step" } } as NonNullable<PlanScopeContext["screen"]>;

    const teaching = { scope: { kind: "step" }, step: { answerable: false } } as NonNullable<
      PlanScopeContext["screen"]
    >;

    const guess = {
      scope: { kind: "step" },
      step: { answerable: false, content: { variant: "guess" }, kind: "hook" },
    } as NonNullable<PlanScopeContext["screen"]>;

    const mock = { scope: { kind: "mock" } } as NonNullable<PlanScopeContext["screen"]>;

    await expect(getInstructions("learn", chapter)).resolves.toBe(
      instructions(["Tutor every goal."], "Read the chapter."),
    );

    await expect(getInstructions("learn", step)).resolves.toBe(
      instructions(["Tutor every goal."], "Don't give the answer away.\nWeigh their reasoning."),
    );

    await expect(getInstructions("learn", teaching)).resolves.toBe(
      instructions(["Tutor every goal."], "Answer directly.\nWeigh their reasoning."),
    );

    await expect(getInstructions("learn", guess)).resolves.toBe(
      instructions(["Tutor every goal."], "\nHint until it's revealed.Weigh their reasoning."),
    );

    await expect(getInstructions("exam", mock)).resolves.toBe(
      instructions(["Tutor every goal.", "Read the exam's notice."], "Read the mock's result."),
    );
  });

  it("lists the pages of the goal the app has open only in the buddy's own conversation about it", async () => {
    vi.mocked(generateText).mockResolvedValue(answer("Sure."));

    await expect(readPagesPrompt(true)).resolves.toContain("- /plan: ");
    await expect(readPagesPrompt()).resolves.not.toContain("- /plan: ");
    await expect(readPagesPrompt()).resolves.toContain("- /settings: ");
  });

  it("waits for a lookup and a search only until their deadlines and leaves room for a search, a lookup, a card and the answer", async () => {
    await getInstructions("learn");
    const options = vi.mocked(generateText).mock.lastCall?.[0];

    expect(options?.timeout).toStrictEqual({
      tools: { lookUpMs: LOOKUP_DEADLINE_MS, searchWebMs: SEARCH_DEADLINE_MS },
    });

    const prepareStep = options?.prepareStep;

    const step = (stepNumber: number) =>
      prepareStep?.({ stepNumber, steps: [] } as unknown as Parameters<
        NonNullable<typeof prepareStep>
      >[0]);

    await expect(step(3)).resolves.toStrictEqual({});
    await expect(step(4)).resolves.toStrictEqual({ toolChoice: "none" });
  });

  it("records what went out to the search, not what the model proposed", async () => {
    const searched = { objective: "Fontes atuais.", search_queries: ["ADI 1194 STF"] };

    vi.mocked(generateText).mockResolvedValueOnce(
      answer("Sure.", [
        { output: { status: "nothingToSearch" }, toolName: "searchWeb" },
        { output: { results: [], searched: [searched], status: "found" }, toolName: "searchWeb" },
      ]),
    );

    const { data } = await generateGoalTutorAnswer({
      contextSnapshot: planContext("exam"),
      links: TEST_TUTOR_LINKS,
      lookUp: vi.fn(),
      offerAppTool: vi.fn(),
      priorTurns: [],
      proposePlanChange: vi.fn(),
      question: "A cláusula ainda vale?",
    });

    expect(data.searches).toStrictEqual([JSON.stringify(searched)]);
  });

  it("can't search in the steps after it searched or looked up the learner's data", async () => {
    await getInstructions("learn");
    const prepareStep = vi.mocked(generateText).mock.lastCall?.[0].prepareStep;

    const after = (toolName: string) =>
      prepareStep?.({
        stepNumber: 1,
        steps: [{ toolCalls: [{ toolName }] }],
      } as unknown as Parameters<NonNullable<typeof prepareStep>>[0]);

    const withoutSearch = { activeTools: ["offerAppTool", "proposePlanChange", "lookUp"] };

    await expect(after("lookUp")).resolves.toStrictEqual(withoutSearch);
    await expect(after("searchWeb")).resolves.toStrictEqual(withoutSearch);
    await expect(after("offerAppTool")).resolves.toStrictEqual({});
  });

  const CARD_FIRST = { activeTools: ["offerAppTool", "proposePlanChange"], toolChoice: "required" };
  const WITHOUT_SEARCH = { activeTools: ["offerAppTool", "proposePlanChange", "lookUp"] };

  it("shows a new goal's card first and never searches for it", async () => {
    const step = await firstSteps({ newGoal: true, search: false });

    await expect(step(0, [])).resolves.toStrictEqual(CARD_FIRST);
    await expect(step(1, ["offerAppTool"])).resolves.toStrictEqual(WITHOUT_SEARCH);
  });

  it("searches first for a question asked next to a new goal, then shows its card", async () => {
    const step = await firstSteps({ newGoal: true, search: true });

    await expect(step(0, [])).resolves.toStrictEqual({
      toolChoice: { toolName: "searchWeb", type: "tool" },
    });

    await expect(step(1, ["searchWeb"])).resolves.toStrictEqual(CARD_FIRST);
    await expect(step(2, ["searchWeb", "offerAppTool"])).resolves.toStrictEqual(WITHOUT_SEARCH);
  });
});
