import { AWAY_PATH, getAwayPath } from "@/lib/family-paths";
import {
  getChildren,
  getMeetingsTogether,
  getQuestions,
  getTeachers,
} from "@zoonk/core/schools/families/get-family";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { ChildDoors } from "./child-doors";
import { ChildHead } from "./child-head";
import { ChildRow } from "./child-row";
import { FamilyQuestions } from "./family-questions";

/** Whoever teaches each child, to say so beside a question of theirs. */
async function readTeacherIds(childIds: readonly string[]): Promise<ReadonlySet<string>> {
  const answers = await Promise.all(childIds.map((personId) => getTeachers({ personId })));

  return new Set(
    answers.flatMap((answer) => (answer.status === "ready" ? answer.data.map(({ id }) => id) : [])),
  );
}

/** Nothing to say while no child has a day left with classes. */
async function readFamilyAway() {
  const [t, children] = await Promise.all([getExtracted(), getChildren()]);
  const list = children.status === "ready" ? children.data : [];
  const [first, ...others] = list.filter(({ nextClassDay }) => nextClassDay !== null);

  if (!first) {
    return null;
  }

  return others.length > 0
    ? {
        href: AWAY_PATH,
        label: t({
          description:
            "[button] A parent with several children tells the school that one won't come, or comes later.",
          message: "Say who’s away or late",
        }),
      }
    : {
        href: getAwayPath(first.id),
        label: t({
          description:
            "[button] A parent tells the school that their only child there, {name}, won't come, or comes later.",
          message: "Say {name} is away or late",
          values: { name: first.name },
        }),
      };
}

/**
 * A family's Today: the one thing that needs an answer, then each child, from every school they go to. A parent with
 * one child has that child's own pages right here, and someone who also works at a school finds them under their day.
 */
export async function FamilyDay({ isOnly }: { isOnly: boolean }) {
  const [mine, children, questions, meetings] = await Promise.all([
    getMySchools(),
    getChildren(),
    getQuestions(),
    getMeetingsTogether(),
  ]);

  if (children.status !== "ready" || children.data.length === 0) {
    return null;
  }

  const teacherIds = await readTeacherIds(children.data.map(({ id }) => id));

  const schools = new Map(mine?.schools.map((school) => [school.id, school]));
  const waiting = questions.status === "ready" ? questions.data : [];
  const together = meetings.status === "ready" ? meetings.data : [];
  const inARow = new Set(together.map(({ deliveryId }) => deliveryId));
  const isSeveral = new Set(children.data.map(({ schoolId }) => schoolId)).size > 1;
  const [only, ...others] = children.data;
  const zoneOf = (schoolId: string) => schools.get(schoolId)?.timeZone ?? "UTC";

  const asked = waiting
    .filter(({ deliveryId }) => !inARow.has(deliveryId))
    .map((question) => ({
      ...question,
      isTeacher: question.from !== null && teacherIds.has(question.from.id),
      school: schools.get(question.schoolId),
    }));

  return (
    <div className="flex flex-col gap-5">
      <FamilyQuestions
        questions={asked}
        together={[...Map.groupBy(together, ({ schoolId }) => schoolId)].map(([id, picks]) => ({
          picks,
          school: schools.get(id),
        }))}
      />
      {isOnly && only && others.length === 0 ? (
        <div className="flex flex-col gap-6 pt-1">
          <ChildHead child={only} timeZone={zoneOf(only.schoolId)} />
          <ChildDoors child={only} />
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
          {children.data.map((child) => (
            <ChildRow
              child={child}
              key={child.id}
              school={isSeveral ? (schools.get(child.schoolId) ?? null) : null}
              timeZone={zoneOf(child.schoolId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Where a phone's thumb is. On a computer it's by the title. */
export async function FamilyAwayBar() {
  const away = await readFamilyAway();

  return (
    away && (
      <BottomBar className="lg:hidden">
        <LearnLink
          className={cn(buttonVariants({ size: "xl", variant: "outline" }), "w-full")}
          href={away.href}
        >
          {away.label}
        </LearnLink>
      </BottomBar>
    )
  );
}

export async function FamilyAwayLink() {
  const away = await readFamilyAway();

  return (
    away && (
      <LearnLink
        className={cn(buttonVariants({ size: "lg", variant: "outline" }), "max-lg:hidden")}
        href={away.href}
      >
        {away.label}
      </LearnLink>
    )
  );
}
