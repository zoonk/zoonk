import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { GoalKindIcon } from "@/components/goal-kind-icon";
import { StateMark } from "@/components/state-mark";
import { type UserGoal, listUserGoals } from "@/data/users/list-user-goals";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate, formatDay, toWords } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { FactSegments } from "@zoonk/learn/_components/task-meta";
import { type DayMeterPart, DaySegment } from "@zoonk/learn/today/day-segments";
import { Meter, MeterFill, MeterParts } from "@zoonk/ui/components/meter";
import {
  CalendarXIcon,
  FastForwardIcon,
  HourglassIcon,
  ListTreeIcon,
  type LucideIcon,
  PencilLineIcon,
  PlayIcon,
  RotateCcwIcon,
  RouteIcon,
} from "lucide-react";
import Link from "next/link";

type OpenSet = NonNullable<UserGoal["openSet"]>;

const LONG_TASK_LABELS: Record<Exclude<OpenSet["kind"], "lessons">, string> = {
  essay: "Essay",
  mock: "Mock exam",
  test: "Test on every topic",
};

/** A skipped stop leaves the learner's meter, so it leaves this one. */
function toSetParts({ stops }: OpenSet): DayMeterPart[] {
  const counted = stops.filter((stop) => stop.status !== "skipped");
  const next = counted.find((stop) => stop.status === "todo");

  return counted.map((stop) => {
    if (stop.status !== "todo") {
      return { id: stop.id, state: "done" };
    }

    return { id: stop.id, state: stop.id === next?.id ? "current" : "ahead" };
  });
}

/** The few lessons the learner has open, as their Today draws them. */
function OpenSetRow({ set }: { set: OpenSet }) {
  const parts = toSetParts(set);
  const done = parts.filter((part) => part.state === "done").length;

  const name =
    set.title ?? (set.kind === "lessons" ? "Last challenges" : LONG_TASK_LABELS[set.kind]);

  return (
    <div className="text-compact flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <span className="min-w-0">
        <span className="text-muted-foreground">On Today</span> {name}
      </span>
      <span className="flex items-center gap-3">
        <MeterParts as="span" className="w-32 shrink-0">
          {parts.map((part) => (
            <DaySegment key={part.id} state={part.state} />
          ))}
        </MeterParts>
        <span className="font-mono text-xs tabular-nums">
          {done} <span className="font-sans">of</span> {parts.length}
        </span>
      </span>
    </div>
  );
}

/** A goal as the learner's plan shows it: how much of it is done, drawn, then what's open now. */
function GoalProgress({ children, goal }: { children?: React.ReactNode; goal: UserGoal }) {
  const title = <span className="text-sm font-medium">{goal.title}</span>;

  const goalKind =
    goal.kind === "language" && goal.targetLanguage
      ? `Learn ${languageName(goal.targetLanguage)}`
      : `${toWords(goal.kind)} goal`;

  return (
    <li className="flex flex-col gap-2.5 py-3.5">
      <div className="flex items-start justify-between gap-4 text-sm">
        <span className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1">
          <GoalKindIcon kind={goal.kind} />
          {goal.primaryCourse ? (
            <Link
              className="hit-area relative underline-offset-3 hover:underline"
              href={`/courses/${goal.primaryCourse.id}`}
              prefetch
            >
              {title}
            </Link>
          ) : (
            title
          )}
          <span className="text-muted-foreground col-start-2 text-xs">
            <FactSegments
              facts={[
                goalKind,
                `Studying in ${languageName(goal.language)}`,
                goal.examBlueprint?.name,
              ]}
            />
          </span>
        </span>
        <StateMark className="text-muted-foreground shrink-0" state={goal.status} />
      </div>

      {goal.plan ? (
        <Meter>
          <MeterFill
            className="bg-success"
            share={goal.lessonsTotal > 0 ? goal.lessonsDone / goal.lessonsTotal : 0}
          />
        </Meter>
      ) : null}

      <div className="text-muted-foreground text-compact flex flex-wrap justify-between gap-x-4 gap-y-1">
        <span>
          {goal.plan ? (
            <>
              <span className="text-foreground tabular-nums">
                {goal.lessonsDone.toLocaleString("en")} of {goal.lessonsTotal.toLocaleString("en")}
              </span>{" "}
              lessons done
            </>
          ) : (
            "No plan"
          )}
        </span>
        {goal.kind === "exam" && goal.targetDate ? (
          <span>Exam on {formatDay(goal.targetDate)}</span>
        ) : null}
        {children ? <span className="basis-full">{children}</span> : null}
      </div>

      {goal.openSet ? <OpenSetRow set={goal.openSet} /> : null}
    </li>
  );
}

/** Overview: what they're studying and how far they are. A goal's name opens its course. */
export async function UserGoals({ userId }: { userId: string }) {
  "use cache: private";

  const goals = await listUserGoals(userId);

  return (
    <AdminSection title={goals.length === 1 ? "Goal" : "Goals"}>
      {goals.length === 0 ? (
        <AdminSectionEmpty>No goals yet.</AdminSectionEmpty>
      ) : (
        <ul className="-my-3.5 flex flex-col divide-y">
          {goals.map((goal) => (
            <GoalProgress goal={goal} key={goal.id} />
          ))}
        </ul>
      )}
    </AdminSection>
  );
}

/** What changed a plan, as its mark; `estimateUpdated` and `missedDays` are on older plans only. */
const CHANGE_ICONS: Partial<Record<string, LucideIcon>> = {
  coverageChanged: ListTreeIcon,
  edited: PencilLineIcon,
  estimateUpdated: HourglassIcon,
  missedDays: CalendarXIcon,
  relearn: RotateCcwIcon,
  resumed: PlayIcon,
  testedOut: FastForwardIcon,
};

async function PlanChanges({ goals }: { goals: UserGoal[] }) {
  const timeZone = await getAdminTimeZone();

  const changes = goals
    .flatMap((goal) => (goal.plan?.changes ?? []).map((change) => ({ change, goal })))
    .toSorted(
      (first, second) => second.change.createdAt.getTime() - first.change.createdAt.getTime(),
    );

  if (changes.length === 0) {
    return <AdminSectionEmpty>No plan changes yet.</AdminSectionEmpty>;
  }

  return (
    <ol className="-my-3 flex flex-col divide-y text-sm">
      {changes.map(({ change, goal }) => {
        const Icon = CHANGE_ICONS[change.kind] ?? RouteIcon;

        return (
          <li className="flex items-start gap-3 py-3" key={change.id}>
            <Icon aria-hidden="true" className="text-muted-foreground mt-0.5 size-4 shrink-0" />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="font-medium">{toWords(change.kind)}</span>
                <span className="text-muted-foreground text-xs">
                  {formatDate(change.createdAt, { timeZone })}
                </span>
              </span>
              <span className="text-muted-foreground max-w-column">{change.reason}</span>
              <span className="text-muted-foreground flex flex-wrap items-center gap-x-3 text-xs">
                <StateMark state={change.status} />
                {goals.length > 1 ? <span>{goal.title}</span> : null}
                {change.model ? (
                  <span>
                    Written by{" "}
                    {[change.model, change.promptVersion].filter(Boolean).join(", prompt ")}
                  </span>
                ) : null}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The Plan tab: each goal's plan drawn as on the Overview, with what the plan itself is, then every change made to it, newest first. */
async function PlanFacts({ goal }: { goal: UserGoal }) {
  const timeZone = await getAdminTimeZone();

  if (!goal.plan) {
    return null;
  }

  const { version } = goal.plan;

  return (
    <FactSegments
      facts={[
        `Plan version ${version}`,
        {
          content: (
            <>
              Goal created{" "}
              <span className="whitespace-nowrap">{formatDate(goal.createdAt, { timeZone })}</span>
            </>
          ),
          key: "created",
        },
      ]}
    />
  );
}

export async function UserPlans({ userId }: { userId: string }) {
  "use cache: private";

  const goals = await listUserGoals(userId);

  return (
    <>
      <AdminSection title={goals.length === 1 ? "Plan" : "Plans"}>
        {goals.length === 0 ? (
          <AdminSectionEmpty>No goals yet.</AdminSectionEmpty>
        ) : (
          <ul className="-my-3.5 flex flex-col divide-y">
            {goals.map((goal) => (
              <GoalProgress goal={goal} key={goal.id}>
                {goal.plan && <PlanFacts goal={goal} />}
              </GoalProgress>
            ))}
          </ul>
        )}
      </AdminSection>

      <AdminSection title="Plan changes">
        <PlanChanges goals={goals} />
      </AdminSection>
    </>
  );
}
