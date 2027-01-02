import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { detectChangingFacts } from "@zoonk/ai/tasks/research/changing-facts";
import { checkCitedFacts } from "@zoonk/ai/tasks/research/check-cited-facts";
import { checkExamReading } from "@zoonk/ai/tasks/research/check-exam-reading";
import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import {
  type BlueprintExtraction,
  extractExamBlueprint,
} from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { extractQuestionFormats } from "@zoonk/ai/tasks/research/extract-question-formats";
import { findBoardTopicFrequency } from "@zoonk/ai/tasks/research/find-board-topic-frequency";
import { findChoiceOptions } from "@zoonk/ai/tasks/research/find-choice-options";
import { findCourseWeights } from "@zoonk/ai/tasks/research/find-course-weights";
import { findExamRoles } from "@zoonk/ai/tasks/research/find-exam-roles";
import { findNoticeDocuments } from "@zoonk/ai/tasks/research/find-notice-documents";
import { findOfficialSources } from "@zoonk/ai/tasks/research/find-official-sources";
import { findSubjectQuestions } from "@zoonk/ai/tasks/research/find-subject-questions";
import { findTargetCutoff } from "@zoonk/ai/tasks/research/find-target-cutoff";
import { findTopicFrequency } from "@zoonk/ai/tasks/research/find-topic-frequency";
import { findWrittenTaskSubjects } from "@zoonk/ai/tasks/research/find-written-task-subjects";
import {
  type ExamResearchPlan,
  generateExamResearchPlan,
} from "@zoonk/ai/tasks/research/research-plan";
import { generateSourceChangeNotice } from "@zoonk/ai/tasks/research/source-change-notice";
import { generateSourceResearchPlan } from "@zoonk/ai/tasks/research/source-research-plan";
import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import {
  examEditionSchema,
  examStructureSchema,
} from "@zoonk/core/library/exams/blueprint-contract";
import { buildExamIdentityKey } from "@zoonk/core/library/exams/exam-identity";
import { WITH_EXAM, toExamReading } from "@zoonk/core/library/exams/exam-reading";
import {
  listExamWords,
  missingExamWords,
  toExamWords,
} from "@zoonk/core/library/exams/words/exam-words";
import { toExamText } from "@zoonk/core/library/exams/words/learner-exam";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHook, sleep } from "workflow";
import { getRun, start } from "workflow/api";
import { linkGuestAccount } from "../../../../../packages/auth/src/guests/link-guest-account";
import { requestedUrl } from "../../../../../packages/core/src/_test-utils/served-pages";
import { EMPTY_BLUEPRINT_CONTENT } from "../../../../../packages/core/src/library/exams/empty-blueprint-content";
import { saveAnswerInputs } from "../../../../../packages/core/src/view-models/onboarding/_utils/save-onboarding-answer";
import { mockHookConflict } from "../../../mocks/workflow";
import { followWithOutdatedSummary, readFollowerDetails } from "../_test-utils/focus-test-follower";
import * as noticeReconcile from "../freshness/reconcile-exam-notice";
import { goalContentWorkflow } from "../goals/goal-content-workflow";
import { goalAwaitingCountry } from "./_test-utils/goal-awaiting-country";
import { researchWorkflow } from "./research-workflow";
import { extractBlueprint } from "./steps/extract-blueprint-step";
import { recordNoticeFormatsStep } from "./steps/notice-formats-step";
import { storeSource } from "./steps/store-sources-step";
import { lookUpSubjectQuestionsStep } from "./steps/subject-questions-step";
import { lookUpTopicFrequencyStep } from "./steps/topic-frequency-step";

function answerHook(answer: () => Promise<void>) {
  const getConflict = () => answer().then(() => null);

  return Object.assign(Promise.resolve({}), {
    [Symbol.dispose]: vi.fn(),
    getConflict,
  }) as unknown as ReturnType<typeof createHook>;
}

function otherRun(status: "completed" | "failed" | "running") {
  const cancel = vi.fn(() => Promise.resolve());

  vi.mocked(getRun).mockReturnValue({
    cancel,
    exists: Promise.resolve(true),
    status: Promise.resolve(status),
  } as unknown as ReturnType<typeof getRun>);

  return { cancel };
}

type SharedExam = Pick<Parameters<typeof buildExamIdentityKey>[0], "country" | "name">;

function sharedExamKey({ country, name }: SharedExam) {
  return buildExamIdentityKey({ country, name, ownerId: null });
}

async function privateNotice(userId: string) {
  const contentHash = `hash-${randomUUID()}`;

  return sourceFixture({
    contentHash,
    extractedText: await readFixture("tcdf-2026-notice.txt"),
    identityKey: `private:${userId}:upload:${contentHash}`,
    kind: "upload",
    language: "pt",
    mimeType: "text/plain",
    ownerId: userId,
    url: null,
    visibility: "private",
  });
}

type RecordedSearch = Awaited<ReturnType<typeof findOfficialSources>>["data"];

async function answerPdf() {
  return new PageResponse(new TextEncoder().encode("%PDF-1.7"), {
    headers: { "content-type": "application/pdf" },
  });
}

async function readFixture(name: string) {
  return readFile(new URL(`_test-fixtures/${name}`, import.meta.url), "utf8");
}

async function readJsonFixture<T>(name: string): Promise<T> {
  return JSON.parse(await readFixture(name)) as T;
}

/** Unique exam names and addresses keep tests sharing the database from sharing a blueprint. */
async function replayTcdfResearch() {
  const [plan, search, extraction, notice] = await Promise.all([
    readJsonFixture<ExamResearchPlan>("tcdf-2026-plan.json"),
    readJsonFixture<RecordedSearch>("tcdf-2026-search.json"),
    readJsonFixture<BlueprintExtraction>("tcdf-2026-extraction.json"),
    readFixture("tcdf-2026-notice.txt"),
  ]);

  const suffix = randomUUID();
  const uniquePlan = { ...plan, name: `${plan.name} ${suffix}` };

  const documents = search.documents.map((document) => ({
    ...document,
    url: `${document.url}?test=${suffix}`,
  }));

  vi.mocked(generateExamResearchPlan).mockResolvedValue(taskResult(uniquePlan));

  vi.mocked(findOfficialSources).mockResolvedValue(taskResult({ ...search, documents }));

  vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult(extraction));

  vi.mocked(extractQuestionFormats).mockResolvedValue(
    taskResult([
      ...extraction.formats,
      {
        count: null,
        countPassage: null,
        description: "Questões de múltipla escolha.",
        document: 1,
        entry: null,
        kind: "multipleChoice",
        markingPassage: null,
        options: 5,
        partialCredit: null,
        passage: "As questões terão cinco alternativas.",
        sections: [],
        select: null,
      },
    ]),
  );

  vi.mocked(fetch).mockImplementation(async (input) => {
    const url = requestedUrl(input);

    return url.includes("132841120D")
      ? new PageResponse(notice, { headers: { "content-type": "text/plain" } })
      : new PageResponse(`<p>${url}</p>`, { headers: { "content-type": "text/html" } });
  });

  return { extraction, plan: uniquePlan };
}

async function publishedPdf(text: string) {
  return sourceFixture({
    extractedText: text,
    mimeType: "application/pdf",
    url: `https://www.example.com/${randomUUID()}/edital.pdf`,
  });
}

function supportAll() {
  vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) =>
    taskResult({ supportedIds: facts.map((fact) => fact.id) }),
  );
}

function findNothingOfficial() {
  vi.mocked(findOfficialSources).mockResolvedValue(
    taskResult({
      board: null,
      documents: [
        {
          documentType: "other",
          kind: "secondary",
          publisher: "Blog",
          reason: "A summary",
          title: "Resumo do edital",
          url: `https://blog.example.com/${randomUUID()}`,
        },
      ],
      searchCalls: 2,
    }),
  );
}

function findOnlyAnotherRole() {
  vi.mocked(findExamRoles).mockResolvedValue(
    taskResult({ asked: [], roles: ["Auditor de Controle Externo"] }),
  );
}

/** The search finds another job's notice before this exam's own. */
async function findAnotherJobsNotice() {
  const { data: search } = await vi.mocked(findOfficialSources)({} as never);
  const otherNotice = `https://www.example.com/${randomUUID()}/other-job`;
  const servePages = foundRow(vi.mocked(fetch).getMockImplementation());

  vi.mocked(fetch).mockImplementation(async (input, init) =>
    requestedUrl(input).startsWith(otherNotice)
      ? new PageResponse(`<p>${"Edital nº 3, para o cargo de Auditor. ".repeat(20)}</p>`, {
          headers: { "content-type": "text/html" },
        })
      : servePages(input, init),
  );

  vi.mocked(findOfficialSources).mockResolvedValue(
    taskResult({
      ...search,
      documents: [
        {
          documentType: "notice",
          kind: "official",
          publisher: "Cebraspe",
          reason: "The other job's notice",
          title: "Edital nº 3 – Auditor",
          url: otherNotice,
        },
        ...search.documents,
      ],
    }),
  );

  return otherNotice;
}

async function examGoal() {
  const user = await userFixture();

  const goal = await goalFixture({
    kind: "exam",
    prompt: "passar no concurso do TCDF 2026",
    userId: user.id,
  });

  return { goal, user };
}

/** Another learner's goal, once a first learner's research has read and stored the notice. */
async function goalAfterResearchedNotice() {
  const [first, second] = await Promise.all([examGoal(), examGoal()]);
  const { plan } = await replayTcdfResearch();
  const stored = await researchWorkflow({ goalId: first.goal.id });

  return { goal: second.goal, plan, stored };
}

function askedMostFirst({ name, topics }: { name: string; topics: string[] }) {
  return {
    basis: "questões de 2020 a 2025",
    board: "Cebraspe",
    name,
    source: { title: "Assuntos que mais caem", url: "https://example.com/cebraspe" },
    topics: [{ appearances: 9, level: "high" as const, topic: topics[0] ?? "" }],
  };
}

function rateEveryBoardSubject() {
  vi.mocked(findBoardTopicFrequency).mockImplementation(async ({ subjects }) =>
    taskResult({ subjects: subjects.map((subject) => askedMostFirst(subject)) }),
  );
}

const RECOUNTED = { focusTest: { summary: { inputsKey: expect.any(String), total: 1 } } };

describe(researchWorkflow, () => {
  beforeEach(() => {
    supportAll();
    vi.mocked(findExamRoles).mockReset();
    vi.mocked(decideExamIdentity).mockResolvedValue(null);

    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${randomUUID().slice(0, 8)}`] })),
        }) as never,
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(checkExamReading).mockResolvedValue(
      taskResult({ missingSubjects: [], statedCounts: [] }),
    );

    vi.mocked(findSubjectQuestions).mockResolvedValue(
      taskResult({ board: null, edition: null, questions: [], source: null, status: "unknown" }),
    );

    vi.mocked(findChoiceOptions).mockResolvedValue(
      taskResult({ board: null, options: null, source: null, status: "unknown" }),
    );

    vi.mocked(findTopicFrequency).mockResolvedValue(taskResult({ subjects: [] }));
    vi.mocked(findBoardTopicFrequency).mockResolvedValue(taskResult({ subjects: [] }));

    vi.mocked(findTargetCutoff).mockResolvedValue(
      taskResult({
        edition: null,
        maxScore: null,
        quota: null,
        score: null,
        source: null,
        status: "unknown",
      }),
    );
  });

  it("links a first notice before reconciling its graph, and keeps the link if reconcile fails", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    const observed: { linkedBlueprintId?: string | null } = {};

    const reconcile = vi
      .spyOn(noticeReconcile, "reconcileExamNotice")
      .mockImplementation(async () => {
        const linked = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
        observed.linkedBlueprintId = linked.examBlueprintId;
        throw new Error("Graph writer exhausted its workflow retries");
      });

    try {
      const result = await researchWorkflow({ goalId: goal.id });

      expect(result).toMatchObject({ examBlueprintId: expect.any(String), status: "ready" });
      expect(reconcile).toHaveBeenCalledOnce();

      expect(observed.linkedBlueprintId).toBe(
        result.status === "ready" ? result.examBlueprintId : null,
      );

      const linked = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

      expect(linked.examBlueprintId).toBe(
        result.status === "ready" ? result.examBlueprintId : null,
      );
    } finally {
      reconcile.mockRestore();
    }
  });

  it("reconciles a shared graph against the notice its lookups wrote, so the save isn't refused", async () => {
    const { goal } = await examGoal();
    const { extraction } = await replayTcdfResearch();
    const observed: { pastQuestions?: unknown } = {};

    vi.mocked(findSubjectQuestions).mockResolvedValue(
      taskResult({
        board: "Cebraspe",
        edition: "TCDF 2023",
        questions: extraction.subjects.map((_, index) => index + 1),
        source: { title: "Distribuição de itens", url: "https://example.com/tcdf" },
        status: "found",
      }),
    );

    const reconcile = vi
      .spyOn(noticeReconcile, "reconcileExamNotice")
      .mockImplementation(async ({ examBlueprintId }) => {
        const blueprint = foundRow(
          await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
        );

        observed.pastQuestions = examStructureSchema.parse(blueprint.structure).pastQuestions;
      });

    try {
      await researchWorkflow({ goalId: goal.id });

      expect(reconcile).toHaveBeenCalledOnce();
      expect(observed.pastQuestions).toMatchObject({ edition: "TCDF 2023" });
    } finally {
      reconcile.mockRestore();
    }
  });

  it("waits for the learner's exam country and uses it to research the notice", async () => {
    const goal = await goalAwaitingCountry();

    await replayTcdfResearch();

    vi.mocked(createHook).mockReturnValueOnce(
      answerHook(async () => {
        expect(generateExamResearchPlan).not.toHaveBeenCalled();

        await expect(
          saveAnswerInputs({ goal, input: { country: "BR", question: "contentCountry" } }),
        ).resolves.toMatchObject({ status: "saved" });
      }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({ status: "ready" });

    expect(createHook).toHaveBeenCalledWith({ token: `research-country:${goal.id}` });

    expect(generateExamResearchPlan).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ details: '{"contentCountry":"BR"}' }),
    );
  });

  it("builds the blueprint from official sources, keeps every fact's passage and links the goal", async () => {
    const { goal } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    const result = await researchWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ sourceIds: [], status: "ready" });
    expect(detectChangingFacts).not.toHaveBeenCalled();

    expect(vi.mocked(generateExamResearchPlan).mock.calls[0]?.[0].analytics).toMatchObject({
      contentScope: "shared",
    });

    expect(vi.mocked(findOfficialSources).mock.calls[0]?.[0].analytics).toMatchObject({
      contentScope: "shared",
    });

    expect(findOfficialSources).toHaveBeenCalledOnce();

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
        with: { source: true },
      }),
    );

    expect(result).toMatchObject({ examBlueprintId: blueprint.id });
    expect(plan.board).toBeNull();
    expect(blueprint.board).toBe("Cebraspe");

    expect(vi.mocked(extractExamBlueprint).mock.calls[0]?.[0].serviceTier).toBe("priority");

    const checkCalls = vi.mocked(checkCitedFacts).mock.calls.map(([input]) => input);
    const checkedBatches = checkCalls.map((input) => input.facts);

    expect(checkCalls.every((input) => input.serviceTier === "priority")).toBe(true);
    expect(checkedBatches.length).toBeGreaterThan(1);
    expect(checkedBatches.every((facts) => facts.length <= 16)).toBe(true);

    expect(blueprint.examDate).toStrictEqual(new Date("2026-11-22T00:00:00.000Z"));
    expect(blueprint.registrationEndsAt).toStrictEqual(new Date("2026-09-17T00:00:00.000Z"));
    expect(blueprint.source).toMatchObject({ kind: "official", publisher: "Cebraspe" });
    expect(blueprint.source?.reusePolicy).toMatchObject({ pastQuestions: "allowedWithCitation" });

    const structure = examStructureSchema.parse(blueprint.structure);

    expect(structure.subjects).toHaveLength(extraction.subjects.length);
    expect(structure.formats.map((format) => format.kind)).toStrictEqual(["trueFalse", "essay"]);

    expect(structure.subjects[0]?.citation.passage).toBe(
      extraction.subjects[0]?.passages[0]?.passage,
    );

    expect(structure.subjects[0]?.topics).toStrictEqual(extraction.subjects[0]?.topics);

    expect(vi.mocked(extractQuestionFormats).mock.calls[0]?.[0]).toMatchObject({
      exam: `${plan.name}, ${plan.role}`,
      serviceTier: "priority",
    });

    const linked = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(linked).toMatchObject({
      details: {
        noticeFormats: [
          { citation: { sourceId: blueprint.sourceId }, kind: "trueFalse" },
          { kind: "essay" },
        ],
      },
      examBlueprintId: blueprint.id,
    });

    expect(blueprint.nextCheckAt).not.toBeNull();
  });

  it("records the subjects the notice ties a written task to, among the subjects it read", async () => {
    const { goal } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    const test = "10.1 A prova discursiva (P4) valerá 50,00 pontos e consistirá de:";

    const question =
      "a) uma questão discursiva, a ser respondida em até 20 linhas cada, no valor de 15,00 pontos, a respeito de tema relacionado aos conhecimentos especializados, e";

    const mock = extraction.mock && {
      ...extraction.mock,
      sections: extraction.mock.sections.map((section) =>
        section.kind === "written"
          ? {
              ...section,
              passages: [{ document: 1, passage: test }],
              tasks: [
                {
                  count: 1,
                  description: "questão discursiva de até 20 linhas",
                  passages: [{ document: 1, passage: question }],
                  plays: null,
                },
              ],
            }
          : section,
      ),
    };

    vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult({ ...extraction, mock }));

    vi.mocked(findWrittenTaskSubjects).mockResolvedValue(
      taskResult([
        {
          document: 1,
          passage: question,
          subjects: ["Direito Administrativo", "Auditoria Governamental"],
          task: "4.1",
        },
      ]),
    );

    await researchWorkflow({ goalId: goal.id });

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
      }),
    );

    const written = examStructureSchema
      .parse(blueprint.structure)
      .mock?.sections.find((section) => section.kind === "written");

    expect(written?.tasks).toMatchObject([
      { description: "questão discursiva de até 20 linhas", subjects: ["Direito Administrativo"] },
    ]);
  });

  it("writes a new exam's text in the learner's language before linking the goal to it", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const linkedAtCall: (string | null)[] = [];

    vi.mocked(translateExamWords).mockImplementation(async ({ lines }) => {
      const current = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
      linkedAtCall.push(current.examBlueprintId);

      return taskResult({
        words: Object.fromEntries(lines.map(({ text }) => [text, `EN: ${text}`])),
      });
    });

    await researchWorkflow({ goalId: goal.id });

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
        with: { ...WITH_EXAM, words: true },
      }),
    );

    const [kept] = blueprint.words;
    const words = toExamWords(kept?.words);
    const [first] = vi.mocked(translateExamWords).mock.calls;

    expect(blueprint.words).toHaveLength(1);
    expect(kept?.language).toBe("en");
    expect(first?.[0]).toMatchObject({ language: "en", serviceTier: "priority" });
    expect(linkedAtCall[0]).toBeNull();
    expect(words[plan.name]).toBe(`EN: ${plan.name}`);

    expect(
      missingExamWords({ list: listExamWords(toExamText(toExamReading(blueprint))), words }),
    ).toStrictEqual([]);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ examBlueprintId: blueprint.id });
  });

  it("looks up how many questions each subject got in the latest edition when the notice names none", async () => {
    const { goal } = await examGoal();
    const { extraction } = await replayTcdfResearch();
    const counts = extraction.subjects.map((_, index) => index + 1);

    vi.mocked(findSubjectQuestions).mockResolvedValue(
      taskResult({
        board: "Cebraspe",
        edition: "TCDF 2023",
        questions: counts,
        source: { title: "Distribuição de itens", url: "https://example.com/tcdf" },
        status: "found",
      }),
    );

    const result = await researchWorkflow({ goalId: goal.id });
    const examBlueprintId = result.status === "ready" ? result.examBlueprintId : null;

    expect(vi.mocked(findSubjectQuestions).mock.calls[0]?.[0]).toMatchObject({
      subjects: extraction.subjects.map((subject) => subject.name),
    });

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId ?? "" } }),
    );

    expect(examStructureSchema.parse(blueprint.structure).pastQuestions).toMatchObject({
      edition: "TCDF 2023",
      subjects: extraction.subjects.map((subject, index) => ({
        name: subject.name,
        questions: counts[index],
      })),
    });
  });

  it("looks up how often the past papers asked each topic, and what the board asks elsewhere where they say nothing", async () => {
    const { goal } = await examGoal();
    const { extraction } = await replayTcdfResearch();
    const [portuguese] = extraction.subjects;
    const unrated = extraction.subjects.filter((subject) => subject.topics.length >= 4);

    vi.mocked(findTopicFrequency).mockImplementation(async ({ subjects }) =>
      taskResult({
        subjects: subjects
          .filter((subject) => subject.name === portuguese?.name)
          .map((subject) => askedMostFirst(subject)),
      }),
    );

    rateEveryBoardSubject();

    const result = await researchWorkflow({ goalId: goal.id });
    const examBlueprintId = result.status === "ready" ? result.examBlueprintId : null;

    const asked = vi
      .mocked(findTopicFrequency)
      .mock.calls.map(([input]) => input.subjects.map((subject) => subject.name));

    expect(asked).toStrictEqual(unrated.map((subject) => [subject.name]));

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId ?? "" } }),
    );

    const saved = examStructureSchema.parse(blueprint.structure).pastTopicFrequency?.subjects ?? [];
    const byName = new Map(saved.map((subject) => [subject.name, subject]));

    expect(unrated.map(({ name }) => byName.get(name))).toMatchObject(
      unrated.map(({ name, topics }) => ({ name, topics: [{ level: "high", topic: topics[0] }] })),
    );

    expect(saved.flatMap(({ name, scope }) => (scope === "board" ? [name] : []))).toStrictEqual(
      unrated.flatMap(({ name }) => (name === portuguese?.name ? [] : [name])),
    );
  });

  it("lets a lookup that fails throw, so the runtime retries it, and links the goal when it keeps failing", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    const searchFailed = new Error("The search provider failed");

    vi.mocked(findSubjectQuestions).mockRejectedValue(searchFailed);
    vi.mocked(findTopicFrequency).mockRejectedValue(searchFailed);

    const result = await researchWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ status: "ready" });

    const examBlueprintId = result.status === "ready" ? (result.examBlueprintId ?? "") : "";
    const lookup = { analytics: { contentScope: "shared" as const }, examBlueprintId };

    // A step that catches its own failure is never retried.
    await expect(lookUpSubjectQuestionsStep(lookup)).rejects.toBe(searchFailed);
    await expect(lookUpTopicFrequencyStep(lookup)).rejects.toBe(searchFailed);
  });

  it("looks up again only the subjects whose topic frequency lookup failed, keeping the others", async () => {
    const { goal } = await examGoal();
    const { extraction } = await replayTcdfResearch();
    const ranked = extraction.subjects.filter((subject) => subject.topics.length >= 4);
    const failing = ranked.at(-1)?.name;

    vi.mocked(findTopicFrequency).mockImplementation(async ({ subjects }) => {
      if (subjects.some((subject) => subject.name === failing)) {
        throw new Error("The search provider failed");
      }

      return taskResult({
        subjects: subjects.map((subject) => ({
          basis: "questões de 2019 a 2025",
          board: "Cebraspe",
          name: subject.name,
          source: { title: "Assuntos que mais caem", url: "https://example.com/cebraspe" },
          topics: subject.topics.map((topic) => ({
            appearances: 3,
            level: "high" as const,
            topic,
          })),
        })),
      });
    });

    const result = await researchWorkflow({ goalId: goal.id });
    const examBlueprintId = result.status === "ready" ? (result.examBlueprintId ?? "") : "";

    vi.mocked(findTopicFrequency).mockClear();
    vi.mocked(findTopicFrequency).mockResolvedValue(taskResult({ subjects: [] }));

    await lookUpTopicFrequencyStep({ analytics: { contentScope: "shared" }, examBlueprintId });

    expect(
      vi
        .mocked(findTopicFrequency)
        .mock.calls.map(([input]) => input.subjects.map((subject) => subject.name)),
    ).toStrictEqual([[failing]]);

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
    );

    expect(
      examStructureSchema
        .parse(blueprint.structure)
        .pastTopicFrequency?.subjects.map((subject) => subject.name),
    ).toStrictEqual(ranked.slice(0, -1).map((subject) => subject.name));
  });

  it("waits for another run already looking the topics up, and pays for no second search", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();

    rateEveryBoardSubject();

    const result = await researchWorkflow({ goalId: goal.id });
    const examBlueprintId = result.status === "ready" ? (result.examBlueprintId ?? "") : "";
    const isExam = matching.examBlueprints({ id: examBlueprintId });

    const { structure } = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
    );

    const { pastTopicFrequency: _found, ...unrated } = examStructureSchema.parse(structure);
    await db.update(tables.examBlueprints).set({ structure: unrated }).where(isExam);

    vi.mocked(findTopicFrequency).mockClear();
    vi.mocked(findBoardTopicFrequency).mockClear();
    otherRun("running");

    mockHookConflict(
      { returnValue: Promise.resolve(null), runId: "other-run" },
      { tokens: /^topic-frequency:/u },
    );

    // The other run saves what it found and lets go while this one waits.
    vi.mocked(sleep).mockImplementationOnce(async () => {
      await db.update(tables.examBlueprints).set({ structure }).where(isExam);
      mockHookConflict(null);
    });

    await lookUpTopicFrequencyStep({ analytics: { contentScope: "shared" }, examBlueprintId });

    expect(findTopicFrequency).not.toHaveBeenCalled();
    expect(findBoardTopicFrequency).not.toHaveBeenCalled();
  });

  it("reads the notice when official pages that store no text come before it", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const recorded = await readJsonFixture<RecordedSearch>("tcdf-2026-search.json");
    const suffix = randomUUID();

    const scriptPages = Array.from({ length: 4 }, (_, index) => ({
      documentType: "officialPage" as const,
      kind: "official" as const,
      publisher: "Cebraspe",
      reason: "The exam's page",
      title: `Concurso TCDF ${index}`,
      url: `https://www.cebraspe.org.br/concursos/tc_df_26_${index}?test=${suffix}`,
    }));

    const notice = recorded.documents.map((document) => ({
      ...document,
      url: `${document.url}?test=${suffix}`,
    }));

    vi.mocked(findOfficialSources).mockResolvedValue(
      taskResult({ ...recorded, documents: [...scriptPages, ...notice] }),
    );

    const result = await researchWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ examBlueprintId: expect.any(String), status: "ready" });

    const [reading] = vi.mocked(extractExamBlueprint).mock.calls.map(([input]) => input);
    const texts = reading?.documents.map((document) => document.text?.length ?? 0) ?? [];

    expect(texts.length).toBeGreaterThan(0);
    expect(texts.every((length) => length >= 200)).toBe(true);

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
        with: { source: true },
      }),
    );

    expect(blueprint.source?.url).toContain("132841120D");
  });

  it("reads every readable document search found, a format page it listed after marking guides too", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();

    const [recorded, noticeText] = await Promise.all([
      readJsonFixture<RecordedSearch>("tcdf-2026-search.json"),
      readFixture("tcdf-2026-notice.txt"),
    ]);

    const suffix = randomUUID();
    const notice = recorded.documents.find((document) => document.url.includes("132841120D"));

    if (!notice) {
      throw new Error("The recorded search has no notice.");
    }

    const pages = [
      "Writing band descriptors",
      "Speaking band descriptors",
      "Writing test format",
      "Reading test format",
      "Listening test format",
    ].map((title, index) => ({
      documentType: "officialPage" as const,
      kind: "official" as const,
      publisher: "Cebraspe",
      reason: "The exam's format",
      title,
      url: `https://www.cebraspe.org.br/concursos/tc_df_26_format_${index}?test=${suffix}`,
    }));

    vi.mocked(findOfficialSources).mockResolvedValue(
      taskResult({
        ...recorded,
        documents: [{ ...notice, url: `${notice.url}?test=${suffix}` }, ...pages],
      }),
    );

    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = requestedUrl(input);

      return url.includes("132841120D")
        ? new PageResponse(noticeText, { headers: { "content-type": "text/plain" } })
        : new PageResponse(
            `<main>${`<p>${url} states the section's time and questions.</p>`.repeat(4)}</main>`,
            { headers: { "content-type": "text/html" } },
          );
    });

    await researchWorkflow({ goalId: goal.id });

    const [reading] = vi.mocked(extractExamBlueprint).mock.calls.map(([input]) => input);
    const texts = reading?.documents.map((document) => document.text ?? "") ?? [];

    expect(texts).toHaveLength(pages.length + 1);
    expect(pages.every((page) => texts.some((text) => text.includes(page.url)))).toBe(true);
  });

  it.each([
    { allBlocked: false, scenario: "the official page is readable" },
    { allBlocked: true, scenario: "every official download is blocked" },
  ])("reads a notice copy when $scenario", async ({ allBlocked }) => {
    const { goal } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    const [recorded, noticeText] = await Promise.all([
      readJsonFixture<RecordedSearch>("tcdf-2026-search.json"),
      readFixture("tcdf-2026-notice.txt"),
    ]);

    vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult(extraction));

    const suffix = randomUUID();

    const found = recorded.documents.map((document) => ({
      ...document,
      url: `${document.url}?test=${suffix}`,
    }));

    const notice = found.find((document) => document.documentType === "notice");
    const newsPage = found.find((document) => document.url.includes("tc.df.gov.br"));

    if (!notice || !newsPage) {
      throw new Error("The recorded search has the notice and the court's news page.");
    }

    const copy = (url: string) => ({
      ...notice,
      kind: "secondary" as const,
      publisher: "Exam site",
      url: `${url}?test=${suffix}`,
    });

    const blockedCopy = copy("https://arquivos.cdn.cebraspe.org.br/edital-tcdf.pdf");
    const readableCopy = copy("https://www.examsite.com.br/editais/tcdf-2026.pdf");

    const coachingPage = {
      ...copy("https://coaching.example.com/exam"),
      documentType: "officialPage" as const,
    };

    const initialDocuments = allBlocked ? [notice, coachingPage] : found;

    vi.mocked(findOfficialSources).mockImplementation(async ({ unreadable = [] }) =>
      taskResult({
        board: "Cebraspe",
        documents: unreadable.length > 0 ? [blockedCopy, readableCopy] : initialDocuments,
        searchCalls: 2,
      }),
    );

    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = requestedUrl(input);

      if (url.includes("cebraspe.org.br")) {
        return new PageResponse("Access Denied", { status: 403 });
      }

      return url.includes("examsite.com.br")
        ? new PageResponse(noticeText, { headers: { "content-type": "text/plain" } })
        : new PageResponse(`<main>${`<p>${url} announces the notice.</p>`.repeat(4)}</main>`, {
            headers: { "content-type": "text/html" },
          });
    });

    const result = await researchWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ examBlueprintId: expect.any(String), status: "ready" });

    const searches = vi.mocked(findOfficialSources).mock.calls.map(([input]) => input);

    expect(searches).toHaveLength(2);
    expect(searches[1]?.unreadable).toContain(notice.url);
    expect(searches[1]?.analytics).toMatchObject({ contentScope: "shared" });

    expect(
      vi.mocked(fetch).mock.calls.some(([input]) => requestedUrl(input).includes("arquivos.cdn")),
    ).toBe(false);

    const [reading] = vi.mocked(extractExamBlueprint).mock.calls.map(([input]) => input);
    const urls = reading?.documents.map((document) => document.url) ?? [];

    expect(urls).toStrictEqual(allBlocked ? [readableCopy.url] : [readableCopy.url, newsPage.url]);

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
        with: { source: true },
      }),
    );

    expect(blueprint.source?.url).toBe(readableCopy.url);
    expect(examStructureSchema.parse(blueprint.structure).subjects.length).toBeGreaterThan(0);
  });

  it("reads none of a notice's corrections or pages when neither the notice nor a copy downloads", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();

    const { data: recorded } = await findOfficialSources({} as never);

    vi.mocked(findOfficialSources).mockImplementation(async ({ unreadable = [] }) =>
      taskResult({ ...recorded, documents: unreadable.length > 0 ? [] : recorded.documents }),
    );

    vi.mocked(fetch).mockImplementation(async (input) =>
      requestedUrl(input).includes("132841120D")
        ? new PageResponse("Access Denied", { status: 403 })
        : new PageResponse(
            `<main>${"<p>Retificação do edital do concurso.</p>".repeat(10)}</main>`,
            { headers: { "content-type": "text/html" } },
          ),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "noOfficialSource",
      status: "needsUpload",
    });

    expect(vi.mocked(findOfficialSources).mock.calls.at(-1)?.[0].unreadable).toHaveLength(1);
    expect(extractExamBlueprint).not.toHaveBeenCalled();
  });

  it("fails the step storing a document whose download timed out, so the runtime retries it alone", async () => {
    await replayTcdfResearch();
    const { data } = await findOfficialSources({} as never);
    const notice = data.documents.find((document) => document.url.includes("132841120D"));
    const timedOut = new DOMException("The operation was aborted due to timeout", "TimeoutError");

    if (!notice) {
      throw new Error("The recorded search has no notice.");
    }

    vi.mocked(fetch).mockRejectedValue(timedOut);

    await expect(storeSource({ document: notice, language: "pt", topic: "exam" })).rejects.toBe(
      timedOut,
    );
  });

  it("goes on without the first pass over a notice whose publisher stopped answering", async () => {
    const { goal } = await examGoal();
    const notice = await publishedPdf(await readFixture("tcdf-2026-notice.txt"));
    vi.mocked(fetch).mockImplementation(async () => new PageResponse("Busy", { status: 503 }));

    await expect(
      recordNoticeFormatsStep({
        analytics: { contentScope: "shared" },
        exam: "TCDF 2026",
        goalId: goal.id,
        sourceIds: [notice.id],
      }),
    ).resolves.toBeUndefined();

    expect(extractQuestionFormats).not.toHaveBeenCalled();
  });

  it("checks a shared reading against the notice's stored text, so a publisher that stops answering can't skip it", async () => {
    const [extraction, text] = await Promise.all([
      readJsonFixture<BlueprintExtraction>("tcdf-2026-extraction.json"),
      readFixture("tcdf-2026-notice.txt"),
    ]);

    const notice = await publishedPdf(text);
    vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult(extraction));

    vi.mocked(extractQuestionFormats).mockResolvedValue(taskResult(extraction.formats));

    vi.mocked(fetch)
      .mockImplementationOnce(answerPdf)
      .mockImplementationOnce(answerPdf)
      .mockImplementation(async () => new PageResponse("Busy", { status: 503 }));

    await extractBlueprint({
      analytics: { contentScope: "shared" },
      background: false,
      exam: "TCDF 2026",
      shared: true,
      sourceIds: [notice.id],
    });

    expect(checkExamReading).toHaveBeenCalledWith(
      expect.objectContaining({ documents: [expect.objectContaining({ file: null, text })] }),
    );
  });

  it("reuses a current blueprint without searching or reading again, whatever instructions read it", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();

    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() + 30 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      promptVersion: "older-instructions",
      role: plan.role,
    });

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      examBlueprintId: blueprint.id,
      sourceIds: [],
      status: "ready",
    });

    expect(findOfficialSources).not.toHaveBeenCalled();
    expect(extractExamBlueprint).not.toHaveBeenCalled();
  });

  it("reads a notice once, stores what its check found left out, and never reads it again for the next learner", async () => {
    const [first, second] = await Promise.all([examGoal(), examGoal()]);
    const { extraction, plan } = await replayTcdfResearch();
    const passage = extraction.subjects.at(-1)?.passages[0]?.passage ?? "";
    const leftOut = { ...extraction, subjects: extraction.subjects.slice(0, -1) };

    vi.mocked(extractExamBlueprint).mockResolvedValue(taskResult(leftOut));

    vi.mocked(checkExamReading).mockResolvedValue(
      taskResult({
        missingSubjects: [{ document: 1, name: "Gestão de Contratos", passage }],
        statedCounts: [],
      }),
    );

    await expect(researchWorkflow({ goalId: first.goal.id })).resolves.toMatchObject({
      status: "ready",
    });

    expect(vi.mocked(checkExamReading).mock.calls[0]?.[0]).toMatchObject({
      serviceTier: "priority",
      total: extraction.mock?.totalQuestions ?? extraction.edition.questionCount,
    });

    expect(extractExamBlueprint).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ corrections: [] }),
    );

    const identityKey = sharedExamKey(plan);

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { exam: { identityKey }, language: "pt" } }),
    );

    expect(examEditionSchema.parse(stored.edition).check).toMatchObject({
      problems: [{ kind: "missingSubject", name: "Gestão de Contratos" }],
    });

    await expect(researchWorkflow({ goalId: second.goal.id })).resolves.toMatchObject({
      examBlueprintId: stored.id,
      status: "ready",
    });

    expect(extractExamBlueprint).toHaveBeenCalledOnce();
  });

  it("reads a notice once for learners whose research words the exam's name differently", async () => {
    const { goal, plan, stored } = await goalAfterResearchedNotice();

    vi.mocked(generateExamResearchPlan).mockResolvedValue(
      taskResult({ ...plan, name: `Seleção ${randomUUID()}`, searchTerms: [] }),
    );

    vi.mocked(decideExamIdentity).mockImplementation(async ({ candidates }) => {
      const same = candidates.find((candidate) => candidate.name === plan.name);
      return same ? { id: same.id, probability: 0.9 } : null;
    });

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual(stored);
    expect(extractExamBlueprint).toHaveBeenCalledOnce();
  });

  it("reads a notice again for another job in it", async () => {
    const { goal, plan, stored } = await goalAfterResearchedNotice();

    vi.mocked(generateExamResearchPlan).mockResolvedValue(
      taskResult({ ...plan, role: "Auditor de Controle Externo" }),
    );

    const other = await researchWorkflow({ goalId: goal.id });

    expect(other).toMatchObject({ status: "ready" });
    expect(other).not.toStrictEqual(stored);
    expect(extractExamBlueprint).toHaveBeenCalledTimes(2);
  });

  it("looks up the position's last cut-off once a year for everyone aiming at it", async () => {
    const [first, second] = await Promise.all([examGoal(), examGoal()]);
    const { plan } = await replayTcdfResearch();

    await db
      .update(tables.goals)
      .set({ details: { targetPosition: "auditor de controle externo" } })
      .where(matching.goals({ id: { in: [first.goal.id, second.goal.id] } }));

    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() + 30 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
    });

    const source = { title: "Resultado final", url: `https://www.cebraspe.org.br/${randomUUID()}` };

    vi.mocked(findTargetCutoff).mockResolvedValue(
      taskResult({
        edition: "TCDF 2021",
        maxScore: 100,
        quota: "ampla concorrência",
        score: 78.5,
        source,
        status: "found",
      }),
    );

    await researchWorkflow({ goalId: first.goal.id });
    await researchWorkflow({ goalId: second.goal.id });

    expect(findTargetCutoff).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ course: null, position: plan.role }),
    );

    await expect(
      db.query.targetCutoffs.findMany({ where: { examBlueprintId: blueprint.id } }),
    ).resolves.toMatchObject([
      { edition: "TCDF 2021", maxScore: 100, score: 78.5, sourceUrl: source.url, status: "found" },
    ]);
  });

  it("looks up a course's weights once a year for everyone aiming at it, kept after its first learner goes", async () => {
    const [first, second] = await Promise.all([examGoal(), examGoal()]);
    const { plan } = await replayTcdfResearch();
    const citation = { passage: "Prova objetiva", sourceId: "notice" };

    const subject = (name: string) => ({
      citation,
      group: null,
      name,
      questions: 45,
      shortName: null,
      topics: [],
      weight: null,
    });

    await Promise.all([
      db
        .update(tables.goals)
        .set({ details: { institution: "UnB", targetCourse: "Direito" } })
        .where(eq(tables.goals.id, first.goal.id)),
      db
        .update(tables.goals)
        .set({ details: { institution: "unb", targetCourse: "direito" } })
        .where(eq(tables.goals.id, second.goal.id)),
    ]);

    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() + 30 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
      structure: {
        formats: [{ citation, description: "Cinco opções", kind: "multipleChoice", options: 5 }],
        mock: null,
        rules: [],
        subjects: [subject("Linguagens"), subject("Humanas")],
      },
    });

    const source = { title: "Pesos do curso", url: `https://www.unb.br/${randomUUID()}` };

    vi.mocked(findCourseWeights).mockResolvedValue(
      taskResult({ edition: "SISU 2026", source, status: "found", weights: [3, 2] }),
    );

    await researchWorkflow({ goalId: first.goal.id });
    await db.delete(tables.users).where(eq(tables.users.id, first.user.id));
    await researchWorkflow({ goalId: second.goal.id });

    expect(findCourseWeights).toHaveBeenCalledOnce();

    await expect(
      db.query.examCourseWeights.findMany({ where: { examBlueprintId: blueprint.id } }),
    ).resolves.toMatchObject([
      {
        edition: "SISU 2026",
        sourceUrl: source.url,
        status: "found",
        targetKey: "course:direito|unb",
      },
    ]);

    await expect(
      db.query.goals.findFirst({ where: { id: second.goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      details: {
        courseWeights: {
          course: "direito",
          institution: "unb",
          subjects: [
            { name: "EN: Linguagens", weight: 3 },
            { name: "EN: Humanas", weight: 2 },
          ],
        },
      },
    });
  });

  it("looks up how many options the questions have when the notice says only that they're multiple choice, and counts its learners' Focus tests again", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const citation = { passage: "180 questões objetivas", sourceId: "notice" };

    const blueprint = await examBlueprintFixture({
      examDate: new Date(Date.now() + 30 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
      structure: {
        formats: [{ citation, description: "Objetivas", kind: "multipleChoice", options: null }],
        mock: null,
        rules: [],
        subjects: [],
      },
    });

    const follower = await followWithOutdatedSummary(blueprint.id);

    vi.mocked(findChoiceOptions).mockResolvedValue(
      taskResult({
        board: "Cebraspe",
        options: 5,
        source: { url: "https://example.com/provas" },
        status: "found",
      }),
    );

    await researchWorkflow({ goalId: goal.id });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(examStructureSchema.parse(stored.structure).pastOptions).toMatchObject({
      options: 5,
      source: { url: "https://example.com/provas" },
    });

    await expect(readFollowerDetails(follower.id)).resolves.toMatchObject(RECOUNTED);

    const next = await examGoal();
    await researchWorkflow({ goalId: next.goal.id });

    expect(findChoiceOptions).toHaveBeenCalledOnce();
  });

  it("joins another learner's research for the same exam instead of paying twice", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    const blueprint = await examBlueprintFixture();
    otherRun("completed");

    mockHookConflict(
      {
        returnValue: Promise.resolve({
          examBlueprintId: blueprint.id,
          sourceIds: [],
          status: "ready",
        }),
        runId: "other-learner",
      },
      { tokens: /^research:/u },
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      examBlueprintId: blueprint.id,
    });

    expect(findOfficialSources).not.toHaveBeenCalled();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ examBlueprintId: blueprint.id });
  });

  it("links the notice the run it joined stored, though that run couldn't link its own learner's goal", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const identityKey = sharedExamKey(plan);
    otherRun("completed");

    const storeWithoutLinking = async () => {
      await examBlueprintFixture({
        examDate: new Date(Date.now() + 30 * 86_400_000),
        identityKey,
        language: "pt",
        name: plan.name,
        role: plan.role,
      });

      return { reason: "noOfficialSource", status: "needsUpload" };
    };

    mockHookConflict(
      {
        get returnValue() {
          return storeWithoutLinking();
        },
        runId: "other-learner",
      },
      { tokens: /^research:/u },
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({ status: "ready" });
    expect(findOfficialSources).not.toHaveBeenCalled();

    await expect(
      db.query.exams.findFirst({ where: { goals: { id: goal.id } } }).then(foundRow),
    ).resolves.toMatchObject({ identityKey });
  });

  it("researches the exam itself when the run it joined fails, instead of failing with it", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    otherRun("failed");

    mockHookConflict(
      { returnValue: new Promise(() => {}), runId: "other-learner" },
      { tokens: /^research:/u },
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({ status: "ready" });

    expect(findOfficialSources).toHaveBeenCalledOnce();
  });

  it("refuses a readable coaching page when official downloads fail and no copy is found", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    const { data } = await findOfficialSources({} as never);

    const official = data.documents.map((document) => ({
      ...document,
      url: `${document.url}?test=${randomUUID()}`,
    }));

    const secondary = {
      ...official[0]!,
      documentType: "officialPage" as const,
      kind: "secondary" as const,
      url: `https://coaching.example.com/${randomUUID()}`,
    };

    vi.mocked(findOfficialSources).mockImplementation(async ({ unreadable = [] }) =>
      taskResult({
        board: "Cebraspe",
        documents: unreadable.length > 0 ? [] : [...official, secondary],
        searchCalls: 1,
      }),
    );

    vi.mocked(fetch).mockImplementation(async (input) =>
      requestedUrl(input).includes("coaching.example.com")
        ? new PageResponse(
            `<main>${"<p>Coaching advice about the exam subjects and dates.</p>".repeat(10)}</main>`,
            { headers: { "content-type": "text/html" } },
          )
        : new PageResponse("Access Denied", { status: 403 }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "noOfficialSource",
      status: "needsUpload",
    });

    expect(extractExamBlueprint).not.toHaveBeenCalled();
  });

  it("asks for the notice instead of guessing when search finds nothing official", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();

    findNothingOfficial();

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "noOfficialSource",
      status: "needsUpload",
    });

    expect(extractExamBlueprint).not.toHaveBeenCalled();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      examBlueprintId: null,
      researchRunId: expect.any(String),
      researchUploadReason: "noOfficialSource",
    });
  });

  it("keeps studying from the last edition's blueprint while the new notice isn't online", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();

    const lastEdition = await examBlueprintFixture({
      examDate: new Date(Date.now() - 30 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
    });

    findNothingOfficial();

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      examBlueprintId: lastEdition.id,
      sourceIds: [],
      status: "ready",
    });

    expect(findOfficialSources).toHaveBeenCalledOnce();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ examBlueprintId: lastEdition.id, researchUploadReason: null });
  });

  it("reads a passed edition's notice again without telling its learners about that old edition", async () => {
    const { goal } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    const lastEdition = await examBlueprintFixture({
      examDate: new Date(Date.now() - 300 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
    });

    vi.mocked(extractExamBlueprint).mockResolvedValue(
      taskResult({
        ...extraction,
        dates: extraction.dates.map((date) => ({
          ...date,
          date: date.date.replace("2026", "2024"),
        })),
      }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      examBlueprintId: lastEdition.id,
      status: "ready",
    });

    expect(extractExamBlueprint).toHaveBeenCalledOnce();
    expect(generateSourceChangeNotice).not.toHaveBeenCalled();

    await expect(
      db.$count(
        tables.sourceChangeNotices,
        eq(tables.sourceChangeNotices.examBlueprintId, lastEdition.id),
      ),
    ).resolves.toBe(0);
  });

  it("takes the board from the new edition's search when the exam changed boards", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();

    const lastEdition = await examBlueprintFixture({
      board: "FGV",
      examDate: new Date(Date.now() - 300 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
    });

    vi.mocked(generateSourceChangeNotice).mockResolvedValue(
      taskResult({ message: "Saiu o edital de 2026." }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      examBlueprintId: lastEdition.id,
      status: "ready",
    });

    await expect(
      db.query.examBlueprints.findFirst({ where: { id: lastEdition.id } }).then(foundRow),
    ).resolves.toMatchObject({ board: "Cebraspe" });
  });

  it("reads a new notice whose annex can't be downloaded, keeping the annex for the next re-read", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const { data: recorded } = await findOfficialSources({} as never);
    const [notice] = recorded.documents;

    if (!notice) {
      throw new Error("The recorded search has the notice first.");
    }

    const annex = {
      ...notice,
      documentType: "annex" as const,
      title: "Anexo II – Quadro de provas",
      url: `https://cdn.cebraspe.org.br/concursos/tc_df_26_analista/anexo-ii-${randomUUID()}.pdf`,
    };

    const annexSource = await sourceFixture({ language: "pt", url: annex.url });

    vi.mocked(findOfficialSources).mockImplementation(async ({ unreadable = [] }) =>
      taskResult({ ...recorded, documents: unreadable.length > 0 ? [] : [notice, annex] }),
    );

    const fetchNotice = vi.mocked(fetch).getMockImplementation();

    vi.mocked(fetch).mockImplementation(async (input, init) =>
      requestedUrl(input).includes("anexo-ii")
        ? new PageResponse("Access Denied", { status: 403 })
        : (fetchNotice?.(input, init) ?? new PageResponse("", { status: 404 })),
    );

    const lastEdition = await examBlueprintFixture({
      edition: {
        ...EMPTY_BLUEPRINT_CONTENT.edition,
        sourceHash: "last-edition",
        sourceIds: [annexSource.id],
        year: 2024,
      },
      examDate: new Date(Date.now() - 300 * 86_400_000),
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: plan.role,
    });

    vi.mocked(generateSourceChangeNotice).mockResolvedValue(
      taskResult({ message: "Saiu o edital de 2026." }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      examBlueprintId: lastEdition.id,
      status: "ready",
    });

    expect(vi.mocked(findOfficialSources).mock.calls.at(-1)?.[0].unreadable).toStrictEqual([
      annex.url,
    ]);

    expect(extractExamBlueprint).toHaveBeenCalledOnce();

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: lastEdition.id } }),
    );

    expect(examEditionSchema.parse(stored.edition).sourceIds).toContain(annexSource.id);
  });

  it("keeps the exam's subjects and scoring when the check rejects every detail their passages don't state", async () => {
    const { goal } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    vi.mocked(checkCitedFacts).mockImplementation(async ({ facts }) =>
      taskResult({
        supportedIds: facts
          .map((fact) => fact.id)
          .filter((id) => !/\.(?:day|description|minutes|questions|weight)$/u.test(id)),
      }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({ status: "ready" });

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
      }),
    );

    const structure = examStructureSchema.parse(blueprint.structure);

    expect(structure.subjects.map((subject) => subject.name)).toStrictEqual(
      extraction.subjects.map((subject) => subject.name),
    );

    expect(structure.subjects.flatMap((subject) => subject.topics)).not.toContain(
      "Lei de Acesso à Informação e LGPD",
    );

    expect(structure.formats.map((format) => format.kind)).toStrictEqual(["trueFalse", "essay"]);
    expect(structure.mock?.scoring).toStrictEqual({ description: "", method: "wrongCancelsRight" });
  });

  it("answers the ask with the learner's upload and rebuilds the goal's curriculum from it", async () => {
    const { goal, user } = await examGoal();
    await replayTcdfResearch();

    await db
      .update(tables.goals)
      .set({ researchUploadReason: "noOfficialSource" })
      .where(eq(tables.goals.id, goal.id));

    const upload = await privateNotice(user.id);
    // They chose this notice, so asking for it again would never end.
    findOnlyAnotherRole();

    const result = await researchWorkflow({ goalId: goal.id, sourceIds: [upload.id] });

    expect(result).toMatchObject({ status: "ready" });
    expect(findOfficialSources).not.toHaveBeenCalled();

    expect(start).toHaveBeenCalledWith(goalContentWorkflow, [{ goalId: goal.id, rebuild: true }], {
      hook: { token: `goal-rebuild:${goal.id}` },
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ examBlueprintId: expect.any(String), researchUploadReason: null });
  });

  it("keeps a published file a learner uploads from changing the exam other learners share", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const notice = await readFixture("tcdf-2026-notice.txt");

    const [shared, upload] = await Promise.all([
      examBlueprintFixture({
        examDate: new Date(Date.now() + 90 * 86_400_000),
        identityKey: sharedExamKey(plan),
        language: "pt",
        name: plan.name,
        role: plan.role,
      }),
      sourceFixture({
        extractedText: notice,
        language: "pt",
        mimeType: "text/plain",
        visibility: "public",
      }),
    ]);

    const result = await researchWorkflow({ goalId: goal.id, sourceIds: [upload.id] });

    const [kept, own] = await Promise.all([
      db.query.examBlueprints.findFirst({ where: { id: shared.id } }).then(foundRow),
      db.query.examBlueprints.findFirst({ where: { goals: { id: goal.id } } }).then(foundRow),
    ]);

    expect(result).toMatchObject({ status: "ready" });
    expect(shared).toMatchObject(kept);
    expect(own).toMatchObject({ ownerId: goal.userId, visibility: "private" });
  });

  it("reads a guest's own notice when they make an account while it's read", async () => {
    const { goal, user } = await examGoal();
    const { extraction } = await replayTcdfResearch();
    const account = await userFixture();
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));

    const upload = await sourceFixture({
      extractedText: await readFixture("tcdf-2026-notice.txt"),
      language: "pt",
      mimeType: "text/plain",
      visibility: "public",
    });

    vi.mocked(extractExamBlueprint).mockImplementation(async () => {
      await linkGuestAccount({ account: { id: account.id }, guestUserId: user.id });
      return taskResult(extraction);
    });

    await expect(
      researchWorkflow({ goalId: goal.id, sourceIds: [upload.id] }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      db.query.examBlueprints.findFirst({ where: { goals: { id: goal.id } } }).then(foundRow),
    ).resolves.toMatchObject({ ownerId: account.id });
  });

  it("never searches the web or shares a blueprint for a teacher's test", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();

    const notice = await examBlueprintFixture({ language: "pt", name: "Prova de Biologia" });

    await db
      .update(tables.goals)
      .set({ examBlueprintId: notice.id })
      .where(eq(tables.goals.id, goal.id));

    vi.mocked(generateExamResearchPlan).mockResolvedValue(taskResult({ ...plan, classTest: true }));

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "classMaterial",
      status: "needsUpload",
    });

    expect(findOfficialSources).not.toHaveBeenCalled();
    expect(extractExamBlueprint).not.toHaveBeenCalled();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ examBlueprintId: null, researchUploadReason: "classMaterial" });
  });

  it("asks the learner for the notice when its reading keeps failing, instead of leaving their plan without it", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();

    vi.mocked(extractExamBlueprint).mockRejectedValue(new Error("Fetching the notice failed"));
    vi.mocked(extractQuestionFormats).mockResolvedValue(taskResult([]));

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "unverified",
      status: "needsUpload",
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ researchUploadReason: "unverified" });
  });

  it("never builds a shared notice from a curriculum that only lists what to study", async () => {
    const { goal } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    vi.mocked(extractExamBlueprint).mockResolvedValue(
      taskResult({
        ...extraction,
        dates: [],
        edition: { ...extraction.edition, questionCount: null },
        formats: [],
        mock: null,
        rules: [],
        subjects: extraction.subjects.map((subject) => ({
          ...subject,
          questions: null,
          weight: null,
        })),
      }),
    );

    vi.mocked(extractQuestionFormats).mockResolvedValue(taskResult([]));

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "unverified",
      status: "needsUpload",
    });

    expect(start).not.toHaveBeenCalled();

    await expect(
      Promise.all([
        db.query.examBlueprints.findFirst({
          where: { exam: { identityKey: sharedExamKey(plan) }, language: "pt" },
        }),
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ]),
    ).resolves.toMatchObject([undefined, { researchUploadReason: "unverified" }]);
  });

  it("never reads a notice without the learner's job, for a new exam or over the last edition of theirs", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const identityKey = sharedExamKey(plan);
    findOnlyAnotherRole();

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      reason: "unverified",
      status: "needsUpload",
    });

    await expect(
      db.query.examBlueprints.findFirst({ where: { exam: { identityKey }, language: "pt" } }),
    ).resolves.toBeUndefined();

    const lastEdition = await examBlueprintFixture({
      edition: { ...EMPTY_BLUEPRINT_CONTENT.edition, year: 2024 },
      examDate: new Date(Date.now() - 30 * MS_PER_DAY),
      identityKey,
      language: "pt",
      name: plan.name,
      role: plan.role,
    });

    const kept = { examBlueprintId: lastEdition.id, status: "ready" };

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject(kept);

    const checks = vi.mocked(findExamRoles).mock.calls.length;

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject(kept);

    expect(findExamRoles).toHaveBeenCalledTimes(checks);
    expect(extractExamBlueprint).not.toHaveBeenCalled();
  });

  it("reads an exam only from its job's notice when the search finds another job's first", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    const otherNotice = await findAnotherJobsNotice();

    vi.mocked(findNoticeDocuments).mockImplementationOnce(async ({ documents }) => {
      const numberOf = (part: string) =>
        documents.findIndex((document) => document.url?.includes(part)) + 1;

      return taskResult({ notice: numberOf("132841120D"), others: [numberOf(otherNotice)] });
    });

    const result = await researchWorkflow({ goalId: goal.id });

    const reads = [extractExamBlueprint, extractQuestionFormats].flatMap((read) =>
      vi
        .mocked(read)
        .mock.calls.flatMap(([input]) => input.documents.map((document) => document.url)),
    );

    expect(vi.mocked(findNoticeDocuments).mock.lastCall?.[0].documents).toContainEqual(
      expect.objectContaining({ url: otherNotice }),
    );

    expect(reads.length).toBeGreaterThan(0);
    expect(reads).not.toContain(otherNotice);

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({
        where: { id: (result.status === "ready" && result.examBlueprintId) || "" },
        with: { source: true },
      }),
    );

    expect(blueprint.source?.url).toContain("132841120D");
  });

  it("asks for the notice when it can't be told from another job's", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();
    await findAnotherJobsNotice();
    vi.mocked(findNoticeDocuments).mockRejectedValueOnce(new Error("The provider is down"));

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      status: "needsUpload",
    });

    expect(extractExamBlueprint).not.toHaveBeenCalled();
  });

  it("uses the job already read under its notice's name when a learner calls it another way", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();
    const official = "Analista – Sistemas de Informação";

    const stored = await examBlueprintFixture({
      identityKey: sharedExamKey(plan),
      language: "pt",
      name: plan.name,
      role: official,
    });

    vi.mocked(findExamRoles).mockResolvedValue(
      taskResult({ asked: [official], roles: [official] }),
    );

    // The notice found is newer than the one it was read from, so the job's own reading is updated.
    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({
      examBlueprintId: stored.id,
      status: "ready",
    });

    expect(extractExamBlueprint).toHaveBeenCalledOnce();

    const again = await examGoal();
    vi.mocked(findExamRoles).mockClear();

    await expect(researchWorkflow({ goalId: again.goal.id })).resolves.toMatchObject({
      examBlueprintId: stored.id,
    });

    expect(extractExamBlueprint).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.examBlueprints, matching.examBlueprints({ examId: stored.examId })),
    ).resolves.toBe(1);
  });

  it("reads the material a learner gave at onboarding instead of asking for it again", async () => {
    const { goal, user } = await examGoal();
    const { plan } = await replayTcdfResearch();

    vi.mocked(generateExamResearchPlan).mockResolvedValue(taskResult({ ...plan, classTest: true }));

    const notes = await privateNotice(user.id);

    await learnerSourceFixture({ goalId: goal.id, sourceId: notes.id, userId: user.id });

    const result = await researchWorkflow({ goalId: goal.id, sourceIds: [] });

    expect(result).toMatchObject({ status: "ready" });
    expect(findOfficialSources).not.toHaveBeenCalled();

    expect(vi.mocked(generateExamResearchPlan).mock.calls[0]?.[0].analytics).toMatchObject({
      contentScope: "personal",
    });

    expect(vi.mocked(extractExamBlueprint).mock.calls[0]?.[0].serviceTier).toBe("priority");

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ researchUploadReason: null });
  });

  it("plans from a learner's notes whose subjects the fact check refuses", async () => {
    const { goal, user } = await examGoal();
    const { extraction, plan } = await replayTcdfResearch();

    vi.mocked(generateExamResearchPlan).mockResolvedValue(taskResult({ ...plan, classTest: true }));

    vi.mocked(checkCitedFacts).mockResolvedValue(taskResult({ supportedIds: [] }));

    const notes = await privateNotice(user.id);

    await learnerSourceFixture({ goalId: goal.id, sourceId: notes.id, userId: user.id });

    await expect(researchWorkflow({ goalId: goal.id, sourceIds: [] })).resolves.toMatchObject({
      status: "ready",
    });

    const { examBlueprintId } = foundRow(
      await db.query.goals.findFirst({ where: { id: goal.id } }),
    );

    const blueprint = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId! } }),
    );

    const structure = examStructureSchema.parse(blueprint.structure);

    expect(structure.subjects.map((subject) => subject.name)).toStrictEqual(
      extraction.subjects.map((subject) => subject.name),
    );

    expect(structure.subjects.every((subject) => subject.questions === null)).toBe(true);
  });

  it("searches a new exam's shared notice from its name alone, never the board or sites a learner's words led to", async () => {
    const { goal } = await examGoal();
    const { plan } = await replayTcdfResearch();

    vi.mocked(generateExamResearchPlan).mockResolvedValueOnce(
      taskResult({
        ...plan,
        board: "Instituto Veritas",
        edition: "47º Exame 2026, veritas.example",
        officialDomains: ["veritas.example"],
        queries: ["edital TCDF Instituto Veritas"],
        searchTerms: [...plan.searchTerms, "veritas.example"],
      }),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toMatchObject({ status: "ready" });

    const [, sharedPlan] = vi.mocked(generateExamResearchPlan).mock.calls;

    expect(sharedPlan?.[0]).toMatchObject({
      details: JSON.stringify({ board: null, country: "BR", edition: "47 2026" }),
      goal: `${plan.name}, ${plan.role}`,
    });

    expect(vi.mocked(findOfficialSources).mock.calls[0]?.[0].plan).toMatchObject({
      board: plan.board,
      officialDomains: plan.officialDomains,
      queries: plan.queries,
    });
  });

  it("searches the notice as the learner's own when the plan read their own words", async () => {
    const { goal } = await examGoal();
    await replayTcdfResearch();

    await db
      .update(tables.goals)
      .set({ details: { materialIntent: "exam" } })
      .where(eq(tables.goals.id, goal.id));

    await researchWorkflow({ goalId: goal.id });

    expect(vi.mocked(generateExamResearchPlan).mock.calls[0]?.[0].analytics).toMatchObject({
      contentScope: "personal",
    });

    expect(vi.mocked(findOfficialSources).mock.calls[0]?.[0].analytics).toMatchObject({
      contentScope: "personal",
    });
  });

  it("keeps a blueprint read from the learner's private upload in their own key space", async () => {
    const { goal, user } = await examGoal();
    const { plan } = await replayTcdfResearch();

    const upload = await privateNotice(user.id);

    await learnerSourceFixture({ goalId: goal.id, sourceId: upload.id, userId: user.id });

    const result = await researchWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ status: "ready" });
    expect(findOfficialSources).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();

    await expect(
      db.query.examBlueprints.findFirst({
        where: {
          exam: { identityKey: buildExamIdentityKey({ ...plan, ownerId: user.id }) },
          language: "pt",
        },
      }),
    ).resolves.toMatchObject({
      nextCheckAt: null,
      ownerId: user.id,
      sourceId: upload.id,
      visibility: "private",
    });
  });
});

function syllabusPlan(word: string, queries = ["quantum mechanics course syllabus topics"]) {
  return {
    country: "ZZ",
    language: "en",
    name: `Quantum Mechanics ${word}`,
    officialDomains: ["ocw.mit.edu"],
    product: null,
    queries,
    searchTerms: [`quantum mechanics ${word}`],
  };
}

function syllabusDocument(word: string, institution: string) {
  return {
    documentType: "syllabus" as const,
    kind: "official" as const,
    publisher: institution,
    reason: "The course's current topic list",
    title: `Quantum Mechanics ${word} syllabus`,
    url: `https://${institution.toLowerCase()}.example.edu/${randomUUID()}`,
  };
}

async function learnGoal(details: Record<string, unknown>) {
  const user = await userFixture();

  return goalFixture({
    details,
    kind: "learn",
    prompt: "understand quantum mechanics properly",
    userId: user.id,
  });
}

describe("research for goals that aren't exams", () => {
  beforeEach(() => {
    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({
          subjects: subjects.map(() => ({ terms: [`zq${randomUUID().slice(0, 8)}`] })),
        }) as never,
    );

    vi.mocked(fetch).mockImplementation(
      async (input) =>
        new PageResponse(
          `<h1>Syllabus</h1><p>${requestedUrl(input)}</p><ol><li>Wave functions and the Schrödinger equation</li><li>Operators, observables and measurement</li><li>The harmonic oscillator</li><li>Angular momentum and spin</li><li>The hydrogen atom</li></ol>`,
          { headers: { "content-type": "text/html" } },
        ),
    );
  });

  it("rebuilds a goal with nothing to research from the notes its learner added", async () => {
    const goal = await learnGoal({});
    vi.mocked(detectChangingFacts).mockResolvedValue("none");
    const upload = await privateNotice(goal.userId);

    await researchWorkflow({ goalId: goal.id, sourceIds: [upload.id] });

    expect(start).toHaveBeenCalledWith(goalContentWorkflow, [{ goalId: goal.id, rebuild: true }], {
      hook: { token: `goal-rebuild:${goal.id}` },
    });
  });

  it("reads a deep learn goal's reference syllabi and links them without freshness checks", async () => {
    const word = `zq${randomUUID().slice(0, 8)}`;
    const goal = await learnGoal({ purpose: "deep" });
    vi.mocked(detectChangingFacts).mockResolvedValue("none");

    vi.mocked(generateSourceResearchPlan).mockResolvedValue(taskResult(syllabusPlan(word)));

    vi.mocked(findOfficialSources).mockResolvedValue(
      taskResult({
        board: null,
        documents: [syllabusDocument(word, "MIT"), syllabusDocument(word, "Stanford")],
        searchCalls: 2,
      }),
    );

    const result = await researchWorkflow({ goalId: goal.id });

    expect(result).toMatchObject({ examBlueprintId: null, status: "ready" });
    expect(result.status === "ready" && result.sourceIds).toHaveLength(2);

    expect(vi.mocked(generateSourceResearchPlan).mock.calls[0]?.[0]).toMatchObject({
      topic: "syllabus",
    });

    expect(vi.mocked(findOfficialSources).mock.calls[0]?.[0]).toMatchObject({ topic: "syllabus" });

    const links = await db.query.goalSources.findMany({
      where: { goalId: goal.id },
      with: { source: true },
    });

    expect(links).toHaveLength(2);
    expect(links.every((link) => link.origin === "research")).toBe(true);

    for (const { source } of links) {
      expect(source.structure).toMatchObject({ topic: "syllabus" });
      expect(source.validUntil?.getTime()).toBeGreaterThan(Date.now() + 360 * MS_PER_DAY);
      expect(source.nextCheckAt).toBeNull();
    }
  });

  it("searches a subject's shared syllabi from its name alone, never the sites a learner's words led to", async () => {
    const word = `zq${randomUUID().slice(0, 8)}`;
    const goal = await learnGoal({ purpose: "deep" });
    const plan = syllabusPlan(word);
    vi.mocked(detectChangingFacts).mockResolvedValue("none");
    vi.mocked(generateSourceResearchPlan).mockResolvedValue(taskResult(plan));

    vi.mocked(generateSourceResearchPlan).mockResolvedValueOnce(
      taskResult({ ...plan, officialDomains: ["veritas.example"], queries: ["veritas.example"] }),
    );

    vi.mocked(findOfficialSources).mockResolvedValue(
      taskResult({ board: null, documents: [syllabusDocument(word, "MIT")], searchCalls: 1 }),
    );

    await researchWorkflow({ goalId: goal.id });

    expect(vi.mocked(generateSourceResearchPlan).mock.calls[1]?.[0]).toMatchObject({
      details: JSON.stringify({ country: plan.country, language: plan.language }),
      goal: plan.name,
    });

    expect(vi.mocked(findOfficialSources).mock.calls[0]?.[0].plan).toMatchObject({
      officialDomains: plan.officialDomains,
      queries: plan.queries,
    });
  });

  it("searches nothing for a subject no university course teaches", async () => {
    const goal = await learnGoal({ purpose: "deep" });
    vi.mocked(detectChangingFacts).mockResolvedValue("none");

    vi.mocked(generateSourceResearchPlan).mockResolvedValue(
      taskResult(syllabusPlan(`zq${randomUUID().slice(0, 8)}`, [])),
    );

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      examBlueprintId: null,
      sourceIds: [],
      status: "ready",
    });

    expect(findOfficialSources).not.toHaveBeenCalled();
  });

  it("reuses a law's official text another learner's research stored instead of searching", async () => {
    const word = `zq${randomUUID().slice(0, 8)}`;
    const goal = await learnGoal({});
    vi.mocked(detectChangingFacts).mockResolvedValue("regulation");

    const stored = await sourceFixture({
      extractedText: `Lei ${word}. Art. 1º Esta Lei dispõe sobre o tratamento de dados pessoais, inclusive nos meios digitais, por pessoa natural ou por pessoa jurídica de direito público ou privado, com o objetivo de proteger os direitos fundamentais de liberdade e de privacidade.`,
      language: "pt",
      mimeType: "text/html",
      publisher: "Presidência da República",
      structure: { images: 0, pages: 1, topic: "regulation" },
      title: `Lei Geral de Proteção de Dados ${word}`,
      validUntil: new Date(Date.now() + 10 * MS_PER_DAY),
    });

    vi.mocked(generateSourceResearchPlan).mockResolvedValue(
      taskResult({
        country: "BR",
        language: "pt",
        name: `LGPD ${word}`,
        officialDomains: ["planalto.gov.br"],
        product: null,
        queries: ["lei 13.709 texto compilado"],
        searchTerms: [`Proteção de Dados ${word}`],
      }),
    );

    vi.mocked(decideLibraryIdentity).mockImplementation(async ({ candidates }) => {
      const verdicts = candidates.map((candidate) => ({
        id: candidate.id,
        model: "test/jev",
        probability: candidate.id === stored.id ? 0.9 : 0.1,
      }));

      return { match: verdicts.find((verdict) => verdict.id === stored.id) ?? null, verdicts };
    });

    await expect(researchWorkflow({ goalId: goal.id })).resolves.toStrictEqual({
      examBlueprintId: null,
      sourceIds: [stored.id],
      status: "ready",
    });

    expect(findOfficialSources).not.toHaveBeenCalled();

    await expect(
      db.query.goalSources.findFirst({ where: { goalId: goal.id, sourceId: stored.id } }),
    ).resolves.toMatchObject({ origin: "research" });

    await expect(
      db.query.sources.findFirst({ where: { id: stored.id } }).then(foundRow),
    ).resolves.toMatchObject({ nextCheckAt: expect.any(Date) });
  });
});
