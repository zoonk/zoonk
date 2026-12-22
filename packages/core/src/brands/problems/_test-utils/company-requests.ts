import { answerBrandProblem } from "@zoonk/ai/tasks/brands/answer-brand-problem";
import {
  type UnderstoodBrandNeed,
  understandBrandNeed,
} from "@zoonk/ai/tasks/brands/understand-brand-need";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { vi } from "vitest";
import { resolveScopeLessons } from "../../../library/curriculum/resolve-lesson-skills";
import {
  attachOutlineChapter,
  finishOutlineChapter,
} from "../../../library/curriculum/save-outline-chapter";
import { getSession } from "../../../users/get-session";
import {
  claimAnswer,
  ensureAnswerCourse,
  finishAnswerCourse,
  planAnswerChapter,
  writeAnswer,
} from "../answer-course";
import { type AnswerTarget } from "../brand-request-contract";
import { toProblemRequest } from "../problem-request";
import {
  completeRequest,
  readLatestProblem,
  readRequest,
  recordRequestRun,
  saveProblem,
} from "../understand-request";

const RUN = "answering";

export const PROVENANCE = {
  generatedAt: new Date(),
  model: "test/fixture",
  promptVersion: "test-v1",
  runId: "test-run",
};

/** What every mocked AI call returns beside its data. */
export function toRun<T>(data: T) {
  return { data, provenance: PROVENANCE, systemPrompt: "", usage: {}, userPrompt: "" };
}

/** `organizationId` puts the person on that company's own site; without it, they're at zoonk.com. */
export function mockVisitor({
  organizationId = null,
  user,
}: {
  organizationId?: string | null;
  user: { id: string; isAnonymous?: boolean | null };
}): void {
  const site = organizationId && { custom: false, hostname: "acme.zoonk.app", organizationId };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Requests only read the identity, the guest flag and the site.
  const session = { site, user } as unknown as Awaited<ReturnType<typeof getSession>>;
  vi.mocked(getSession).mockResolvedValue(session);
}

export function mockNeed(need: Partial<UnderstoodBrandNeed> = {}): void {
  vi.mocked(understandBrandNeed).mockResolvedValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads the answer and its provenance, never the token usage.
    toRun({
      fileLine: "",
      isPersonal: false,
      outcome: "helps",
      products: [{ key: "P1", line: "Reminds customers for you" }],
      sameAs: "",
      searchTerms: ["late invoices"],
      summary: "Customers pay late because nobody reminds them.",
      title: "Get paid on time",
      ...need,
    }) as unknown as Awaited<ReturnType<typeof understandBrandNeed>>,
  );
}

export function mockAnswer(lessons: number): void {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Core reads the answer and its provenance, never the token usage.
  const answer = toRun({
    description: "Send reminders that get invoices paid.",
    lessons: Array.from({ length: lessons }, (_, index) => ({
      canDo: `Do step ${index + 1}`,
      description: `Covers step ${index + 1}.`,
      estimatedMinutes: 3,
      skills: [`Do step ${index + 1} ${crypto.randomUUID()}`],
      title: `Step ${index + 1}`,
    })),
    objectives: ["Get paid on time"],
    skillKeys: [],
    title: "Paid before the due date",
    tools: [],
  }) as unknown as Awaited<ReturnType<typeof answerBrandProblem>>;

  vi.mocked(answerBrandProblem).mockResolvedValue(answer);

  vi.mocked(generateSearchTerms).mockImplementation(
    async ({ subjects }) =>
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only the terms are read.
      toRun({ subjects: subjects.map(() => ({ terms: [] })) }) as unknown as Awaited<
        ReturnType<typeof generateSearchTerms>
      >,
  );

  vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });
}

/** A request's run, without a problem to match it with. */
export async function readRequestInSteps(draftId: string): Promise<string | null> {
  const draft = await recordRequestRun({ draftId, runId: "reading" });
  const reading = draft && (await readRequest(draftId));

  if (!draft || !reading) {
    throw new Error("The request is missing.");
  }

  if (reading.problemId) {
    const { problemId } = reading;
    await completeRequest({ draftId, problemId, reading, userId: draft.userId });
    return problemId;
  }

  const request = toProblemRequest({ draft, reading });

  const saved =
    request &&
    (await saveProblem({ latestId: await readLatestProblem(request), reading, request }));

  const problemId = saved?.status === "saved" ? saved.problemId : null;
  await completeRequest({ draftId, problemId, reading, userId: draft.userId });
  return problemId;
}

/** An answer's run, as its workflow makes it. */
export async function answerInSteps(target: AnswerTarget) {
  const course = await ensureAnswerCourse(target);

  if (!course || !(await claimAnswer({ chapterId: course.chapterId, workflowRunId: RUN }))) {
    throw new Error("There's nothing to answer.");
  }

  const written = await writeAnswer({ target, workflowRunId: RUN });

  if (!written) {
    throw new Error("The answer wasn't written.");
  }

  const plan = await planAnswerChapter({ course, target, workflowRunId: RUN, written });

  const attached = await attachOutlineChapter({
    plan,
    resolution: {
      id: course.chapterId,
      kind: "existing",
      match: "exact",
      probability: null,
      verdicts: [],
    },
  });

  const lessonIds = attached.lessons && (await resolveScopeLessons(attached.lessons));
  const saved = await finishOutlineChapter({ ...attached, lessonIds, plan });
  await finishAnswerCourse({ course, status: "completed", workflowRunId: RUN });
  return { ...course, lessonIds: saved.lessonIds };
}
