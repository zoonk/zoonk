import { CourseContinueLink, CourseGoalSwitch } from "@/components/catalog/course-progress";
import { Field, Headline } from "@/components/marketing/poster-field";
import { PageStartDestination, PageStartMark } from "@/components/public/page-start";
import { StartFreeNote } from "@/components/public/start-free-note";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getCourseStartHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { ClosingBuddy } from "./closing-buddy";
import { type CourseTone } from "./course-tone";

/**
 * A course's start: "Start course" opens the course's start (a few questions, then the plan).
 * Opening that page creates nothing, so a crawler or a prefetch spends nothing; `nofollow` keeps
 * crawlers on the indexed pages. A learner whose plan follows the course gets "Continue your plan".
 * `chapterId` starts the plan from that chapter.
 */
export async function CourseStart({
  chapterId,
  courseId,
  floating = true,
}: {
  chapterId?: string | null;
  courseId: string;
  /** The phone's floating start goes where this one goes; only the page's first start tells it. */
  floating?: boolean;
}) {
  const t = await getExtracted();
  const href = getCourseStartHref({ chapterId, courseId });

  return (
    <div className="st-cstart">
      <PageStartMark />
      {floating && <PageStartDestination href={href} label={t("Start course")} />}

      <CourseGoalSwitch
        continueLink={<CourseContinueLink className="st-cstart-go" courseId={courseId} />}
        courseId={courseId}
        startLinks={
          <Link className="st-cstart-go" href={href} prefetch={false} rel="nofollow">
            {t("Start course")}
          </Link>
        }
      />
    </div>
  );
}

/**
 * A course page's last screen, on the course's color: its question, then Zu on the course's start,
 * with the way to the prices. For a learner whose plan follows the course, the question says so.
 */
export async function CourseClosing({
  chapterId,
  course,
  floating = false,
  mood = "happy",
  question,
  tone = "blue",
}: {
  chapterId?: string | null;
  course: { id: string };
  /** The page's only start, so the header's and the phone's copies open the course too. */
  floating?: boolean;
  mood?: BuddyExpression;
  question: ReactNode;
  tone?: CourseTone;
}) {
  const t = await getExtracted();

  return (
    <Field aria-labelledby="closing-title" tone={tone}>
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline className="st-cclose-title" id="closing-title" size="wide">
          <CourseGoalSwitch
            continueLink={t("Your plan follows this course")}
            courseId={course.id}
            startLinks={question}
          />
        </Headline>

        <div className="st-close-bar st-cclose-bar">
          <ClosingBuddy kind={DEFAULT_BUDDY.kind} mood={mood} />
          <CourseStart chapterId={chapterId} courseId={course.id} floating={floating} />
        </div>

        <p className="st-note">
          <StartFreeNote pricing />
        </p>
      </div>
    </Field>
  );
}
