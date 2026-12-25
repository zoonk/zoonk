import "server-only";
import { type OnboardingDraft, db, foundRow, sameAs } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { findOwnSources } from "../../../library/sources/own-sources";
import { CSV_CONTENT_TYPE } from "../../../library/sources/source-limits";
import { type LearnerSession } from "../../../users/get-session";
import { NOT_PRIVATE } from "../../sites/private-site";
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
  | "organizationId"
  | "prompt"
  | "runId"
  | "sourceIds"
  | "status"
  | "understanding"
  | "userId"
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

/**
 * The person's own request. One of another company's site, another person's, or on a page that was
 * taken down since, reads as missing, so nothing more is written for that company.
 */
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

  const draft = await db.query.onboardingDrafts.findFirst({
    where: {
      id: requestId,
      organization: { brandSite: { ...NOT_PRIVATE, removedAt: { isNull: true } } },
      organizationId: session.site?.organizationId ?? { isNotNull: true },
      userId: session.user.id,
    },
  });

  return draft?.organizationId ? { ...draft, organizationId: draft.organizationId } : null;
}

function toFileKind(mimeType: string | null): BrandRequestView["files"][number]["kind"] {
  if (mimeType?.startsWith("image/")) {
    return "photo";
  }

  return mimeType === CSV_CONTENT_TYPE ? "table" : "document";
}

/** One the person removed since is left out, so sending the rest again never fails on it. */
async function loadFiles({
  organizationId,
  sourceIds,
  userId,
}: Pick<OnboardingDraft, "organizationId" | "sourceIds" | "userId">): Promise<
  BrandRequestView["files"]
> {
  const uploads = await findOwnSources({ organizationId, origin: "upload", sourceIds, userId });

  const sources = await db.query.sources.findMany({
    columns: { id: true, mimeType: true },
    where: { id: { in: [...uploads.resolved] } },
  });

  const kinds = new Map(sources.map(({ id, mimeType }) => [id, toFileKind(mimeType)]));

  return uploads.resolved.flatMap((id) => {
    const kind = kinds.get(id);
    return kind ? [{ id, kind }] : [];
  });
}

async function loadAnswer(target: AnswerTarget | null): Promise<BrandRequestView["answer"]> {
  const course = target && (await readAnswerCourse(target));

  const chapter =
    course?.status === "completed"
      ? await db.query.chapters.findFirst({
          columns: { title: true },
          where: { id: course.chapterId },
          with: {
            lessons: {
              columns: {},
              orderBy: { position: "asc" },
              with: { lesson: { columns: { title: true } } },
            },
          },
        })
      : null;

  return chapter
    ? { lessons: chapter.lessons.map(({ lesson }) => lesson.title), title: chapter.title }
    : null;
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

async function loadCompany(organizationId: string | null): Promise<BrandRequestView["company"]> {
  const { brandSite, domain, ...company } = foundRow(
    await db.query.organizations.findFirst({
      columns: { domain: true, logo: true, name: true, slug: true },
      where: { id: sameAs(organizationId) },
      with: { brandSite: { columns: { claimedAt: true, color: true } } },
    }),
  );

  return {
    ...company,
    color: brandSite?.color ?? null,
    domain: brandSite?.claimedAt ? domain : null,
  };
}

export async function toBrandRequestView(draft: Draft): Promise<BrandRequestView> {
  const understanding = readBrandUnderstanding(draft.understanding);
  const helping = understanding?.status === "helps" ? understanding.products : [];

  const [products, goal, files, answer, company] = await Promise.all([
    db.query.products.findMany({
      columns: { id: true, imageUrl: true, name: true },
      where: {
        archivedAt: { isNull: true },
        id: { in: helping.map((product) => product.productId) },
      },
    }),
    db.query.goals.findFirst({
      columns: { id: true },
      orderBy: { createdAt: "desc" },
      where: { onboardingDraftId: draft.id, status: { ne: "archived" } },
    }),
    loadFiles(draft),
    loadAnswer(getAnswerTarget({ draft, understanding })),
    loadCompany(draft.organizationId),
  ]);

  const offered = new Map(products.map((product) => [product.id, product]));
  const asked = understanding && "need" in understanding ? understanding : null;

  return {
    answer,
    company,
    fileLine: asked?.fileLine ?? null,
    files,
    generationId: draft.runId,
    goalId: goal?.id ?? null,
    id: draft.id,
    language: draft.language,
    need: asked?.need.title ?? null,
    products: helping.flatMap(({ line, productId }) => {
      const product = offered.get(productId);
      return product ? [{ ...product, line }] : [];
    }),
    status: toStatus({ draft, understanding }),
    words: draft.prompt,
  };
}
