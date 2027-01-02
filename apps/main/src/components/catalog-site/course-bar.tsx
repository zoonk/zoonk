import {
  CourseContinueLink,
  CourseGoalSwitch,
  CourseJobSwitch,
} from "@/components/catalog/course-progress";
import { PageStartDestination, PageStartMark } from "@/components/public/page-start";
import { StartFreeNote } from "@/components/public/start-free-note";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getCourseStartHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { type BuddyExpression } from "@zoonk/ui/components/buddy";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { keepDashes } from "@zoonk/utils/spaced-marks";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { ClosingBuddy } from "./closing-buddy";
import { type CourseTone } from "./course-tone";
import { type ExamJobStart } from "./exam-job-starts";

const NO_JOBS: readonly ExamJobStart[] = [];

function JobLink({ courseId, job: { day, name, pay } }: { courseId: string; job: ExamJobStart }) {
  return (
    <Link
      className="st-cstart-go st-job-go"
      href={getCourseStartHref({ courseId, job: name })}
      rel="nofollow"
    >
      <span>
        {keepDashes(name)}
        {(day ?? pay) && (
          <small>
            <FactSegments facts={[pay, day]} />
          </small>
        )}
      </span>
      <ChevronRightIcon aria-hidden="true" />
    </Link>
  );
}

/**
 * A course's start: "Start course" opens the course's start (a few questions, then the plan).
 * Opening that page creates nothing, so a crawler or a prefetch spends nothing; `nofollow` keeps
 * crawlers on the indexed pages. A learner whose plan follows the course gets "Continue your plan".
 * `chapterId` starts the plan from that chapter. Several of an exam's `jobs` each start from a button
 * of their own, and the page's other starts ask which. A single one needs no choosing, so its button
 * says what it does.
 */
export async function CourseStart({
  chapterId,
  courseId,
  floating = true,
  jobs = NO_JOBS,
}: {
  chapterId?: string | null;
  courseId: string;
  /** The phone's floating start goes where this one goes; only the page's first start tells it. */
  floating?: boolean;
  jobs?: readonly ExamJobStart[];
}) {
  const t = await getExtracted();
  const [only, ...others] = jobs;
  const job = only && others.length === 0 ? only.name : null;
  const href = getCourseStartHref({ chapterId, courseId, job });
  const continueLink = <CourseContinueLink className="st-cstart-go" courseId={courseId} />;

  return (
    <div className="st-cstart">
      <PageStartMark />
      {floating && <PageStartDestination href={href} label={t("Start course")} />}

      {others.length > 0 ? (
        <CourseJobSwitch
          continueLink={continueLink}
          courseId={courseId}
          jobs={jobs.map((item) => ({
            id: item.id,
            link: <JobLink courseId={courseId} job={item} />,
            name: item.name,
          }))}
        />
      ) : (
        <CourseGoalSwitch
          continueLink={continueLink}
          courseId={courseId}
          startLinks={
            <Link className="st-cstart-go" href={href} rel="nofollow">
              {t("Start course")}
            </Link>
          }
        />
      )}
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
  jobs,
  mood = "happy",
  question,
  tone = "blue",
}: {
  chapterId?: string | null;
  course: { id: string };
  /** The page's only start, so the header's and the phone's copies open the course too. */
  floating?: boolean;
  jobs?: readonly ExamJobStart[];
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
          <CourseStart chapterId={chapterId} courseId={course.id} floating={floating} jobs={jobs} />
        </div>

        <p className="st-note">
          <StartFreeNote pricing />
        </p>
      </div>
    </Field>
  );
}
