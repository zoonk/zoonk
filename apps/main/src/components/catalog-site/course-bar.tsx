import {
  CourseBarLabel,
  CourseContinueLink,
  CourseGoalSwitch,
  CourseStartLabel,
} from "@/components/catalog/course-progress";
import { PageStartDestination, PageStartMark } from "@/components/public/page-start";
import { StartFreeNote } from "@/components/public/start-free-note";
import { Link } from "@/i18n/navigation";
import { getCourseStartHref } from "@/lib/public/public-hrefs";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Buddy, type BuddyExpression } from "@zoonk/ui/components/buddy";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CatalogMark } from "./catalog-mark";

export type BarCourse = {
  id: string;
  imageUrl: string | null;
  targetLanguage: string | null;
  title: string;
};

const GO_ICON = <ChevronRightIcon aria-hidden="true" className="st-cbar-chevron" />;

/**
 * The box of a course's pages, holding the course itself: its mark and its name (or, under a headline
 * that already names it, `words` that say more about it) and "Start course", which opens the
 * course's start (a few questions, then the plan) exactly as the catalog always
 * has. Opening that page creates nothing, so a crawler or a prefetch spends nothing; `nofollow` keeps
 * crawlers on the indexed pages. A learner whose plan follows the course gets "Continue your plan".
 * `chapterId` starts the plan from that chapter.
 */
export async function CourseBar({
  chapterId,
  course,
  floating = true,
  words,
}: {
  chapterId?: string | null;
  course: BarCourse;
  /** The phone's floating start goes where this bar goes; only the page's first bar tells it. */
  floating?: boolean;
  words?: string;
}) {
  const t = await getExtracted();
  const href = getCourseStartHref({ chapterId, courseId: course.id });

  return (
    <div className="st-bar st-cbar">
      <PageStartMark />
      {floating && <PageStartDestination href={href} label={t("Start course")} />}

      <div className="st-bar-form">
        <p className="st-bar-say">
          <CourseBarLabel courseId={course.id} title={course.title}>
            {words ? (
              <span className="st-bar-label st-cbar-words">{words}</span>
            ) : (
              <>
                <CatalogMark course={course} />
                <span className="st-bar-label">{course.title}</span>
              </>
            )}
          </CourseBarLabel>
        </p>

        <CourseGoalSwitch
          continueLink={
            <CourseContinueLink className="st-bar-go st-cbar-go" courseId={course.id}>
              {GO_ICON}
            </CourseContinueLink>
          }
          courseId={course.id}
          startLinks={
            <Link className="st-bar-go st-cbar-go" href={href} prefetch={false} rel="nofollow">
              <CourseStartLabel />
              {GO_ICON}
            </Link>
          }
        />
      </div>
    </div>
  );
}

/**
 * A course page's last screen, on the ink band: its question, Zu, and the course's box again with
 * the way to the prices. For a learner whose plan follows the course, the question says so instead.
 */
export async function CourseClosing({
  chapterId,
  course,
  mood = "happy",
  question,
}: {
  chapterId?: string | null;
  course: BarCourse;
  mood?: BuddyExpression;
  question: string;
}) {
  const t = await getExtracted();

  return (
    <section aria-labelledby="closing-title" className="st-close st-wrap">
      <h2 className="st-display st-cclose-title st-trim" id="closing-title">
        <CourseGoalSwitch
          continueLink={
            <span className="st-cclose-plan">{t("Your plan follows this course")}</span>
          }
          courseId={course.id}
          startLinks={question}
        />
      </h2>

      <div className="st-close-bar">
        <Buddy
          aria-hidden="true"
          beltColor="white"
          className="st-zu"
          energy={100}
          expression={mood}
          fit="ink"
          kind={DEFAULT_BUDDY.kind}
        />
        <CourseBar chapterId={chapterId} course={course} floating={false} />
      </div>

      <div className="st-note st-cclose-note">
        <StartFreeNote pricing />
      </div>
    </section>
  );
}
