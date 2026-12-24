import { type getStudent } from "@zoonk/core/schools/day/get-day";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { CircleAlertIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { StudentDays } from "./student-days";
import { StudentFamily } from "./student-family";
import { StudentLearning } from "./student-learning";
import { StudentNotes } from "./student-notes";

type SeenStudent = Extract<Awaited<ReturnType<typeof getStudent>>, { status: "ready" }>["data"];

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
      kinds={answer.data.kinds}
      name={name}
      notes={answer.data.notes}
      personId={personId}
      today={answer.data.today}
    />
  );
}

/** How a student is doing, each part only for whoever may see it. */
export function TeacherParts({
  children,
  hasFamily,
  personId,
  student: { alerts, may, name },
}: {
  /** What the office keeps, under it. */
  children: React.ReactNode;
  /** False where the office's own part has the family. */
  hasFamily: boolean;
  personId: string;
  student: SeenStudent;
}) {
  // On a phone what everyone must know comes first, and the family last.
  return (
    <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[minmax(0,1fr)_19rem] lg:grid-rows-[auto_1fr] lg:gap-x-16">
      {alerts.length > 0 && (
        <div className="lg:col-start-2">
          <GoodToKnow alerts={alerts} />
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        {may.seeLearning && <StudentLearning personId={personId} />}
        {may.seeAttendance && <StudentDays personId={personId} />}
        {may.seeNotes && <Notes canWrite={may.writeNotes} name={name.full} personId={personId} />}
        {children}
      </div>
      {hasFamily && may.seeFamily && (
        <div className="lg:col-start-2">
          <StudentFamily personId={personId} />
        </div>
      )}
    </div>
  );
}
