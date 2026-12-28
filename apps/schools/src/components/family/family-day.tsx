import {
  getChildren,
  getMeetingsTogether,
  getQuestions,
} from "@zoonk/core/schools/families/get-family";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { cn } from "@zoonk/ui/lib/utils";
import { ChildParts } from "./child-parts";
import { ChildSection } from "./child-section";
import { MeetingsTogether } from "./meetings-together";
import { QuestionCard } from "./question-card";

/**
 * A family's Today: what needs an answer, then each child, from every school they go to. A parent with one child has all
 * there is about them right here, and someone who also works at a school finds each under their own day.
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

  const schools = new Map(mine?.schools.map((school) => [school.id, school]));
  const waiting = questions.status === "ready" ? questions.data : [];
  const together = meetings.status === "ready" ? meetings.data : [];
  const inARow = new Set(together.map(({ deliveryId }) => deliveryId));
  const asked = waiting.filter(({ deliveryId }) => !inARow.has(deliveryId));

  return (
    <div className={cn("flex flex-col gap-10", isOnly && "max-w-column")}>
      {asked.map((question) => (
        <QuestionCard key={question.deliveryId} question={question} />
      ))}
      {[...Map.groupBy(together, ({ schoolId }) => schoolId)].map(([id, picks]) => (
        <MeetingsTogether key={id} picks={picks} />
      ))}
      {children.data.map((child) => {
        const school = schools.get(child.schoolId);
        const timeZone = school?.timeZone ?? "UTC";

        return (
          <ChildSection child={child} key={child.id} school={school} timeZone={timeZone}>
            {isOnly && children.data.length === 1 && (
              <ChildParts
                child={child}
                shown={new Set(waiting.map(({ deliveryId }) => deliveryId))}
                timeZone={timeZone}
              />
            )}
          </ChildSection>
        );
      })}
    </div>
  );
}
