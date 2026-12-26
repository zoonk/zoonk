import {
  getChildren,
  getMeetingsTogether,
  getQuestions,
} from "@zoonk/core/schools/families/get-family";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { getExtracted } from "next-intl/server";
import { ChildSection } from "./child-section";
import { MeetingsTogether } from "./meetings-together";
import { QuestionCard } from "./question-card";

/**
 * A family's Today: what needs an answer, then each child, from every school they go to. Someone who also
 * works at a school finds it under their own day.
 */
export async function FamilyDay({ isOnly }: { isOnly: boolean }) {
  const [t, mine, children, questions, meetings] = await Promise.all([
    getExtracted(),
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
    <div className="flex flex-col gap-10">
      {asked.map((question) => (
        <QuestionCard key={question.deliveryId} question={question} />
      ))}
      {[...Map.groupBy(together, ({ schoolId }) => schoolId)].map(([id, picks]) => (
        <MeetingsTogether key={id} picks={picks} />
      ))}
      {isOnly && asked.length === 0 && together.length === 0 && (
        <p className="flex items-center gap-2.5 text-lg">
          <DoneMark className="size-6" />
          {t({
            description: "A family's page, when no school asks them anything.",
            message: "Nothing to do today",
          })}
        </p>
      )}
      {children.data.map((child) => (
        <ChildSection
          child={child}
          key={child.id}
          school={schools.get(child.schoolId)}
          timeZone={schools.get(child.schoolId)?.timeZone ?? "UTC"}
        />
      ))}
    </div>
  );
}
