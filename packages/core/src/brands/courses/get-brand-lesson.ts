import "server-only";
import { type ContentFix, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type BrandRefusal, DASHBOARD_CLIENT } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { toReviewItems } from "../changes/_utils/review-items";
import { loadReviewNames } from "../changes/_utils/review-names";
import { changesLine } from "../changes/_utils/screen-lines";
import { type EditableText, readEditableTexts } from "./_utils/screen-edits";

export type { EditableText } from "./_utils/screen-edits";

const HISTORY_SHOWN = 20;

export type LessonScreen = {
  id: string;
  picture: { alt: string | null; url: string } | null;
  texts: EditableText[];
};

export type LessonChange = {
  at: string;
  id: string;
  lines: { after: string | null; before: string | null }[];
  proposer: { image: string | null; name: string } | null;
  undone: boolean;
  /** A tool proposed it for them, such as Claude. */
  viaTool: boolean;
};

export type BrandLessonDetail = {
  course: { id: string; title: string } | null;
  history: LessonChange[];
  id: string;
  screens: LessonScreen[];
  title: string;
};

function findHistory({ lessonId, organizationId }: { lessonId: string; organizationId: string }) {
  return prisma.contentFix.findMany({
    include: {
      proposer: { select: { image: true, name: true } },
      revertedBy: { select: { id: true }, where: { status: "applied" } },
    },
    orderBy: { id: "desc" },
    take: HISTORY_SHOWN,
    where: { organizationId, status: "applied", unit: "lesson", unitId: lessonId },
  });
}

async function readHistory({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}): Promise<LessonChange[]> {
  const fixes = await findHistory({ lessonId, organizationId });

  const parsed = fixes.map((fix) => ({ changes: contentFixChangesSchema.parse(fix.changes), fix }));

  const names = await loadReviewNames({
    changes: parsed.flatMap(({ changes }) => changes),
    organizationId,
    units: fixes satisfies Pick<ContentFix, "unit" | "unitId">[],
  });

  return parsed.map(({ changes, fix }) => ({
    at: (fix.decidedAt ?? fix.createdAt).toISOString(),
    id: fix.id,
    lines: changes
      .flatMap((change) => toReviewItems(change, names))
      .flatMap((item) => {
        if (item.kind === "field") {
          return [{ after: item.after, before: item.before }];
        }

        return item.kind === "screen" || item.kind === "lesson"
          ? item.lines
              .filter((line) => changesLine(line))
              .map(({ after, before }) => ({ after, before }))
          : [];
      }),
    proposer: fix.proposer,
    undone: fix.revertedBy.length > 0,
    viaTool: fix.proposerClientId !== DASHBOARD_CLIENT,
  }));
}

/** One of the company's lessons as its team edits it: what each screen says, and what changed before. */
export async function getBrandLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lesson: BrandLessonDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const lesson = isUuid(lessonId)
    ? await prisma.lesson.findFirst({
        include: {
          homeChapter: {
            select: { homeCourse: { select: { archivedAt: true, id: true, title: true } } },
          },
          steps: {
            include: { mediaAsset: { select: { alt: true, url: true } } },
            orderBy: { position: "asc" },
            where: CURRENT_STEPS,
          },
        },
        where: { id: lessonId, organizationId: reader.organizationId, ownerId: null },
      })
    : null;

  if (!lesson) {
    return { status: "notFound" };
  }

  const course = lesson.homeChapter?.homeCourse;

  return {
    lesson: {
      course: course && !course.archivedAt ? { id: course.id, title: course.title } : null,
      history: await readHistory({ lessonId, organizationId: reader.organizationId }),
      id: lesson.id,
      screens: lesson.steps.map(({ content, id, kind, mediaAsset }) => ({
        id,
        picture: mediaAsset?.url ? { alt: mediaAsset.alt, url: mediaAsset.url } : null,
        texts: readEditableTexts({ content, kind }),
      })),
      title: lesson.title,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
