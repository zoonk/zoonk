import "server-only";
import { type OnboardingDraft, and, listOf, prisma, related } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { findOwnSources } from "../../../library/sources/own-sources";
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

  const { site, user } = session;

  const draft = await prisma.orm.public.OnboardingDraft.where({ id: requestId, userId: user.id })
    .where((row) =>
      and(
        row.organization.some((company) => company.brandSite.some({ removedAt: null })),
        site ? row.organizationId.eq(site.organizationId) : row.organizationId.isNotNull(),
      ),
    )
    .first();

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
  const uploads = await findOwnSources({
    organizationId,
    origin: "upload",
    sourceIds: listOf(sourceIds),
    userId,
  });

  const sources = await prisma.orm.public.Source.where((row) => row.id.in(uploads.resolved))
    .select("id", "mimeType")
    .all();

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
      ? await prisma.orm.public.Chapter.where({ id: course.chapterId })
          .select("title")
          .include("lessons", (taught) =>
            taught
              .orderBy((row) => row.position.asc())
              .select("lessonId")
              .include("lesson", (lesson) => lesson.select("title")),
          )
          .first()
      : null;

  return (
    chapter && {
      lessons: chapter.lessons.map(({ lesson }) => related(lesson).title),
      title: chapter.title,
    }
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

async function loadCompany(organizationId: string | null): Promise<BrandRequestView["company"]> {
  if (!organizationId) {
    throw new Error("The request belongs to no company");
  }

  const { brandSite, domain, ...company } = await prisma.orm.public.Organization.where({
    id: organizationId,
  })
    .select("domain", "logo", "name", "slug")
    .include("brandSite", (brandSiteRow) => brandSiteRow.select("claimedAt", "color"))
    .firstOrThrow();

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
    prisma.orm.public.Product.where((productRow) =>
      and(
        productRow.archivedAt.isNull(),
        productRow.id.in(helping.map((product) => product.productId)),
      ),
    )
      .select("id", "imageUrl", "name")
      .all(),
    prisma.orm.public.Goal.where((goalRow) =>
      and(goalRow.onboardingDraftId.eq(draft.id), goalRow.status.neq("archived")),
    )
      .orderBy((goalRow) => goalRow.createdAt.desc())
      .select("id")
      .first(),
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
