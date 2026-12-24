import { getPageProgress } from "@/lib/page-progress";
import { getMainLanguage, toCompany } from "@/lib/site";
import { type AcademyCourse, getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { getBrandAcademy } from "@zoonk/core/brands/academy/get-brand-academy";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { FinishLater } from "./finish-later";
import { SetupScreen } from "./setup-screen";
import { WritingProgress } from "./writing-progress";
import { WritingWait } from "./writing-wait";

/** Between what four real companies took: 62, 87, 134 and 135 seconds (24 Dec 2026). */
const USUAL_SECONDS = 110;

/** Rows the list starts with, so the first courses land where they were awaited. */
const ROOM = 5;

function Row({ children, picture }: { children: React.ReactNode; picture: React.ReactNode }) {
  return (
    <li className="flex items-center gap-4">
      {picture}
      <span className="flex min-w-0 flex-1 flex-col gap-1">{children}</span>
    </li>
  );
}

async function WrittenCourse({
  color,
  course: { imageUrl, title },
  source,
}: {
  color: string | null;
  course: AcademyCourse;
  /** What it was written from, where they come from more than one place. */
  source: AcademyCourse["source"];
}) {
  const t = await getExtracted();

  return (
    <Row picture={<CoursePicture className="size-20" color={color} imageUrl={imageUrl} />}>
      <span className="text-base leading-snug font-semibold wrap-anywhere">{title}</span>
      {source && (
        <span className="text-muted-foreground text-sm wrap-anywhere">
          {source.kind === "question" ? t("What customers ask you") : source.name}
        </span>
      )}
    </Row>
  );
}

function CourseRoom() {
  return (
    <Row picture={<span className="bg-muted size-20 shrink-0 rounded-xl" />}>
      <Skeleton as="span" className="h-4 w-4/5 rounded-sm" />
      <Skeleton as="span" className="h-3.5 w-2/5 rounded-sm" />
    </Row>
  );
}

/** Its team took every course off the page, where they can put them back. */
async function hasHiddenCourses(language: string): Promise<boolean> {
  const academy = await getBrandAcademy({ language });
  return academy.status === "ready" && academy.hidden.length > 0;
}

/** A company's courses, each as it's written and what it came from, then the academy they make. */
export async function AcademyWriting({ site }: { site: LiveSite }) {
  const language = getMainLanguage(site);

  const [t, now, progress, { courses, writing }] = await Promise.all([
    getExtracted(),
    getRequestInstant(),
    getPageProgress({ language, site }),
    getAcademy({ language, organizationId: site.organizationId }),
  ]);

  if (!writing.isWriting && courses.length > 0) {
    return redirect({ href: "/", locale: language });
  }

  if (!writing.isWriting && (await hasHiddenCourses(language))) {
    return redirect({ href: "/dashboard/courses", locale: language });
  }

  const sources = new Set(courses.map(({ source }) => JSON.stringify(source)));
  const rooms = writing.isWriting ? Math.max(ROOM - courses.length, 1) : 0;

  return (
    <SetupScreen
      aria-busy={writing.isWriting}
      end={<FinishLater />}
      line={
        writing.isWriting &&
        t({
          description:
            "Under “Writing your academy”: whoever waits can close the page, and gets an email once the courses are written.",
          message: "You can leave. We’ll email you when it’s ready.",
        })
      }
      step="academy"
      title={t({
        description:
          "Title while a company's courses are written, over the list where each one shows up.",
        message: "Writing your academy",
      })}
    >
      {writing.isWriting && (
        <WritingProgress
          company={toCompany(site)}
          now={now}
          startedAt={writing.startedAt}
          usualSeconds={USUAL_SECONDS}
        >
          {courses.length > 0 &&
            t({
              description: "How many courses of a company's academy are written so far.",
              message: "{count, plural, one {# course} other {# courses}}",
              values: { count: courses.length },
            })}
        </WritingProgress>
      )}
      {(courses.length > 0 || rooms > 0) && (
        <ul className="flex flex-col gap-5">
          {courses.map((course) => (
            <WrittenCourse
              color={site.color}
              course={course}
              key={course.id}
              source={sources.size > 1 ? course.source : null}
            />
          ))}
          {Array.from({ length: rooms }, (_, index) => (
            <CourseRoom key={courses.length + index} />
          ))}
        </ul>
      )}
      <WritingWait progress={progress} writing={writing.isWriting} />
    </SetupScreen>
  );
}
