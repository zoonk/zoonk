import { LeftSchool } from "@/components/app/left-school";
import { type CurrentSchool } from "@/lib/current-school";
import { Suspense } from "react";
import { TownDay, type readTown } from "../town/town-day";
import { FirstDay } from "./first-day";
import { ClassCircles } from "./leaders/class-circles";
import { MySteps } from "./my-steps";
import { type readOwnDay } from "./read-own-day";
import { TeacherDay } from "./teacher-day";
import { TestsLeft } from "./tests-left";

type OwnDay = NonNullable<Awaited<ReturnType<typeof readOwnDay>>>;

/** A teacher's day, with what they also do for the school or its town under it. */
export function TeacherToday({
  current,
  day,
  firstDay,
  own,
  steps,
  testsLeft,
  town,
}: Pick<OwnDay, "day" | "own" | "steps"> & {
  current: CurrentSchool;
  firstDay: OwnDay["facts"];
  testsLeft: React.ComponentProps<typeof TestsLeft> | null;
  town: Awaited<ReturnType<typeof readTown>>;
}) {
  // Their own class, or whoever waits, has the page's one button.
  const isBusy =
    own.today.hasClasses ||
    own.schools.some(({ absent, families }) => absent.count > 0 || families.count > 0);

  const hasDay = day !== null && day.classes.length > 0;

  const hasMore = [
    firstDay !== null && !own.today.hasClasses,
    hasDay,
    steps.length > 0,
    testsLeft !== null,
    town !== null,
  ].includes(true);

  // Someone who teaches has their day first: a class is on now, and the rest can wait.
  return (
    <div className="flex flex-col gap-10">
      <LeftSchool />
      {/* What's kept shows at once, and what never is joins it a moment later. */}
      <Suspense fallback={<TeacherDay hasMore {...own} counts={null} stuck={null} />}>
        <TeacherDay hasMore={hasMore} {...own} />
      </Suspense>
      {town && <TownDay {...town} />}
      <MySteps steps={steps} />
      {/* The first step of a new school is the page's one button, and once somebody waits it can wait too. */}
      {testsLeft && isBusy && <TestsLeft {...testsLeft} />}
      {firstDay && <FirstDay facts={firstDay} isBusy={isBusy} schoolId={current.school.id} />}
      {testsLeft && !isBusy && <TestsLeft {...testsLeft} />}
      {day && <ClassCircles day={day} mayTake={current.areas.attendance === "change"} />}
    </div>
  );
}
