import { getComeBacks } from "@zoonk/core/schools/attention/get-talks";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import { type SeenStudent } from "@zoonk/core/schools/people/see-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleAlertIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { ComeBacks } from "../attention/come-backs";
import { StudentDays } from "./student-days";
import { StudentFamily } from "./student-family";
import { StudentLearning } from "./student-learning";
import { StudentNotes } from "./student-notes";
import { StudentTalks } from "./student-talks";
import { StudentWriting } from "./student-writing";

async function GoodToKnow({ alerts }: { alerts: string[] }) {
  const t = await getExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Good to know")}</PageSectionTitle>
      <ListGroup>
        {alerts.map((alert) => (
          <ListRow key={alert}>
            <ListRowIcon className="text-warning">
              <CircleAlertIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{alert}</ListRowTitle>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

async function Notes({
  canWrite,
  name,
  personId,
}: {
  canWrite: boolean;
  name: string;
  personId: string;
}) {
  const answer = await getNotes({ personId });

  if (answer.status !== "ready" || (!canWrite && answer.data.notes.length === 0)) {
    return null;
  }

  return (
    <StudentNotes
      canWrite={canWrite}
      hasFamilies={answer.data.hasFamilies}
      kinds={answer.data.kinds}
      name={name}
      notes={answer.data.notes}
      personId={personId}
      readers={answer.data.readers}
      today={answer.data.today}
    />
  );
}

/** Only whoever follows students leaves themselves a day to come back to one. */
async function Reminders({ name, personId }: { name: string; personId: string }) {
  const answer = await getComeBacks({ personId });

  return answer.status === "ready" && answer.data.canChange ? (
    <ComeBacks
      steps={answer.data.steps}
      student={{ id: personId, name }}
      today={answer.data.today}
    />
  ) : null;
}

export function hasSideColumn({
  hasFamily,
  hasFile,
  student: { alerts, may },
}: {
  hasFamily: boolean;
  /** The office keeps something of them. */
  hasFile: boolean;
  student: SeenStudent;
}): boolean {
  return hasFile || alerts.length > 0 || (hasFamily && may.seeFamily);
}

/** How a student is doing, each part only for whoever may see it. */
export function TeacherParts({
  away,
  children,
  file,
  hasFamily,
  personId,
  student,
}: {
  /** Where the days they won't come are written, over the ones they missed. */
  away: React.ReactNode;
  /** Their family as the office keeps it, under it. */
  children: React.ReactNode;
  /** What's written down of them and seldom read, beside the rest on a wide screen. Null when it isn't theirs. */
  file: React.ReactNode;
  /** False where the office's own part has the family. */
  hasFamily: boolean;
  personId: string;
  student: SeenStudent;
}) {
  const { alerts, hears, may, name } = student;

  // On a phone what everyone must know comes first, and the family last.
  return (
    <div
      className={cn(
        "flex flex-col gap-10",
        hasSideColumn({ hasFamily, hasFile: file !== null, student }) &&
          "lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_1fr] lg:gap-x-16",
      )}
    >
      {alerts.length > 0 && (
        <div className="lg:col-start-2">
          <GoodToKnow alerts={alerts} />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {may.seeLearning && (
          <StudentLearning classId={student.classes[0]?.id} personId={personId} />
        )}
        <StudentWriting personId={personId} />
        {may.seeAttendance ? <StudentDays personId={personId}>{away}</StudentDays> : away}
        {may.writeNotes && <Reminders name={name.full} personId={personId} />}
        {hears !== null && <StudentTalks personId={personId} />}
        {may.seeNotes && <Notes canWrite={may.writeNotes} name={name.full} personId={personId} />}
        {children}
      </div>
      {(file !== null || (hasFamily && may.seeFamily)) && (
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-2">
          {hasFamily && may.seeFamily && (
            <StudentFamily isReached={hears === null || hears.length > 0} personId={personId} />
          )}
          {file}
        </div>
      )}
    </div>
  );
}
