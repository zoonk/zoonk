import "server-only";
import { type OnboardingDraft, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { CSV_CONTENT_TYPE } from "../../../library/sources/source-limits";
import { type LearnerSession } from "../../../users/get-session";
import { readAnswerCourse } from "../answer-course";
import {
  type AnswerTarget,
  type BrandRequestView,
  type BrandUnderstanding,
} from "../brand-request-contract";
import { readBrandUnderstanding } from "./read-understanding";

type Draft = Pick<
  OnboardingDraft,
  | "brandProblemId"
  | "id"
  | "language"
  | "prompt"
  | "runId"
  | "sourceIds"
  | "status"
  | "understanding"
>;

/** What the plan of an understood request answers; null when there's nothing to plan. */
export function getAnswerTarget({
  draft,
  understanding,
}: {
  draft: Pick<OnboardingDraft, "brandProblemId" | "id">;
  understanding: BrandUnderstanding | null;
}): AnswerTarget | null {
  if (understanding?.status !== "helps") {
    return null;
  }

  return draft.brandProblemId
    ? { id: draft.brandProblemId, kind: "problem" }
    : { id: draft.id, kind: "request" };
}

/** The person's own request; one of another company's site, or another person's, reads as missing. */
export async function findOwnedRequest({
  requestId,
  session,
}: {
  requestId: string;
  session: LearnerSession;
}): Promise<(OnboardingDraft & { organizationId: string }) | null> {
  if (!isUuid(requestId)) {
    return null;
  }

  const draft = await prisma.onboardingDraft.findFirst({
    where: {
      id: requestId,
      organizationId: session.site?.organizationId ?? { not: null },
      userId: session.user.id,
    },
  });

  return draft?.organizationId ? { ...draft, organizationId: draft.organizationId } : null;
}

function toFileKind(mimeType: string | null): BrandRequestView["fileKinds"][number] {
  if (mimeType?.startsWith("image/")) {
    return "photo";
  }

  return mimeType === CSV_CONTENT_TYPE ? "table" : "document";
}

async function loadFileKinds(sourceIds: readonly string[]) {
  const sources = await prisma.source.findMany({
    select: { id: true, mimeType: true },
    where: { id: { in: [...sourceIds] } },
  });

  const kinds = new Map(sources.map(({ id, mimeType }) => [id, toFileKind(mimeType)]));
  return sourceIds.flatMap((id) => kinds.get(id) ?? []);
}

async function loadAnswer(target: AnswerTarget | null): Promise<BrandRequestView["answer"]> {
  const course = target && (await readAnswerCourse(target));

  const chapter =
    course?.status === "completed"
      ? await prisma.chapter.findUnique({
          select: {
            lessons: {
              orderBy: { position: "asc" },
              select: { lesson: { select: { title: true } } },
            },
            title: true,
          },
          where: { id: course.chapterId },
        })
      : null;

  return (
    chapter && { lessons: chapter.lessons.map(({ lesson }) => lesson.title), title: chapter.title }
  );
}

function toStatus({
  draft,
  understanding,
}: {
  draft: Draft;
  understanding: BrandUnderstanding | null;
}): BrandRequestView["status"] {
  if (draft.status === "understood") {
    return understanding?.status ?? "failed";
  }

  return draft.status === "failed" ? "failed" : "reading";
}

export async function toBrandRequestView(draft: Draft): Promise<BrandRequestView> {
  const understanding = readBrandUnderstanding(draft.understanding);
  const helping = understanding?.status === "helps" ? understanding.products : [];

  const [products, goal, fileKinds, answer] = await Promise.all([
    prisma.product.findMany({
      select: { id: true, name: true },
      where: { id: { in: helping.map((product) => product.productId) } },
    }),
    prisma.goal.findFirst({
      orderBy: { createdAt: "desc" },
      select: { id: true },
      where: { onboardingDraftId: draft.id, status: { not: "archived" } },
    }),
    loadFileKinds(draft.sourceIds),
    loadAnswer(getAnswerTarget({ draft, understanding })),
  ]);

  const names = new Map(products.map(({ id, name }) => [id, name]));
  const asked = understanding && "need" in understanding ? understanding : null;

  return {
    answer,
    fileKinds,
    fileLine: asked?.fileLine ?? null,
    generationId: draft.runId,
    goalId: goal?.id ?? null,
    id: draft.id,
    language: draft.language,
    need: asked?.need.title ?? null,
    products: helping.flatMap(({ line, productId }) => {
      const name = names.get(productId);
      return name ? [{ id: productId, line, name }] : [];
    }),
    status: toStatus({ draft, understanding }),
    words: draft.prompt,
  };
}
