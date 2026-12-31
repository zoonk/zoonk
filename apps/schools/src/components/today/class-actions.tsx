import { getClassPath, getPlanPath, getTeachPath } from "@/lib/school-paths";
import { type TodayMeeting } from "@zoonk/core/schools/day/list-today";
import { type ComingLesson } from "@zoonk/core/schools/teaching/get-plan-list";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { getLessonPath } from "./lesson-path";

/** The one button of a class that has begun: what's planned, planning it, or the class where there's nothing of ours. */
export function StartClass({
  coming,
  hasLessons,
  isReady,
  meeting: { classId, plans, state },
}: {
  coming: ComingLesson | null;
  hasLessons: boolean;
  /** Still to come, so its plan is only to be looked at. */
  isReady: boolean;
  meeting: TodayMeeting;
}) {
  const t = useExtracted();
  const [plan] = plans;

  if (plan && hasLessons) {
    return isReady || state !== "planned" ? (
      <SeePlan planId={plan.id} />
    ) : (
      <EnterLink href={getTeachPath(plan.id)} size="lg">
        {t({ description: "[button] A teacher starts giving a class.", message: "Start class" })}
      </EnterLink>
    );
  }

  return coming?.lesson && !plan ? <PlanIt coming={coming} /> : <OpenClass classId={classId} />;
}

function SeePlan({ planId }: { planId: string }) {
  const t = useExtracted();

  return (
    <EnterLink href={getPlanPath(planId)} size="lg">
      {t({ description: "[button] Opens the plan of a class.", message: "See the plan" })}
    </EnterLink>
  );
}

function PlanIt({ coming }: { coming: ComingLesson }) {
  const t = useExtracted();

  return (
    <EnterLink href={getLessonPath(coming)} size="lg">
      {t({ description: "[button] Plans the class this card is about.", message: "Plan it" })}
    </EnterLink>
  );
}

function OpenClass({ classId }: { classId: string }) {
  const t = useExtracted();

  return (
    <EnterLink href={getClassPath(classId)} size="lg">
      {t({ description: "[button] Opens the class's own page.", message: "Open the class" })}
    </EnterLink>
  );
}

/** The same for a class of another day. */
export function GetReady({ coming }: { coming: ComingLesson }) {
  const { classId, lesson } = coming;

  if (!lesson) {
    return <OpenClass classId={classId} />;
  }

  return lesson.planId ? <SeePlan planId={lesson.planId} /> : <PlanIt coming={coming} />;
}
