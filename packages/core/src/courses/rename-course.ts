import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { found, isPrismaUniqueConstraintError, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString, toSlug } from "@zoonk/utils/string";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag, getCourseRouteCacheTag } from "../cache/tags";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";

type RenameCourseResult =
  | { slug: string; status: "renamed"; title: string }
  | StaffWriteHold
  | { status: "forbidden" | "invalidSlug" | "notFound" | "slugTaken" | "unauthorized" };

/** Preserve unchanged stored slugs byte for byte, including values predating the current rules. */
function getUpdatedSlug({ currentSlug, submitted }: { currentSlug: string; submitted: string }) {
  return submitted === currentSlug ? currentSlug : toSlug(submitted);
}

/** Requires a staff passkey approval and expires both the old and new route, including cached misses. */
export async function renameCourseForAdmin({
  approval,
  courseId,
  slug: submittedSlug,
  title,
}: {
  approval?: PasskeyAssertion;
  courseId: string;
  slug: string;
  title: string;
}): Promise<RenameCourseResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { courseId, kind: "renameCourse", slug: submittedSlug, title },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const course = isUuid(courseId)
    ? await prisma.orm.public.Course.where({ id: courseId })
        .select("slug")
        .include("organization", (organization) => organization.select("slug"))
        .first()
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  const slug = getUpdatedSlug({ currentSlug: course.slug, submitted: submittedSlug });

  if (!slug) {
    return { status: "invalidSlug" };
  }

  const { error } = await safeAsync(() =>
    found(
      prisma.orm.public.Course.where({ id: courseId }).updateAll({
        normalizedTitle: normalizeString(title),
        slug,
        title,
      }),
    ),
  );

  if (isPrismaUniqueConstraintError(error)) {
    return { status: "slugTaken" };
  }

  if (error) {
    throw error;
  }

  const brandSlug = course.organization?.slug;

  revalidateCourseContent([
    getCourseCacheTag(courseId),
    COURSE_LIST_CACHE_TAG,
    ...(brandSlug
      ? [
          getCourseRouteCacheTag({ brandSlug, courseSlug: course.slug }),
          getCourseRouteCacheTag({ brandSlug, courseSlug: slug }),
        ]
      : []),
  ]);

  return { slug, status: "renamed", title };
}
