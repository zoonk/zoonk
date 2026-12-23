import { NotHere } from "@/components/app/not-here";
import { SignInGate } from "@/components/app/sign-in-gate";
import { Face } from "@/components/class/face";
import { StudentDays } from "@/components/student/student-days";
import { StudentFamily } from "@/components/student/student-family";
import { StudentLearning } from "@/components/student/student-learning";
import { StudentNotes } from "@/components/student/student-notes";
import { getClassPath, getStudentPath } from "@/lib/school-paths";
import { getStudent } from "@zoonk/core/schools/day/get-day";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { CircleAlertIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/[personId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one student.", message: "Student" }) };
}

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

async function Student({ params }: Props) {
  const [t, { personId }] = await Promise.all([getExtracted(), params]);

  if (!isUuid(personId)) {
    return <NotHere />;
  }

  const answer = await getStudent({ personId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getStudentPath(personId)} />;
  }

  if (answer.status !== "ready") {
    return <NotHere />;
  }

  const { alerts, classes, may, name } = answer.data;
  const [schoolClass] = classes;

  return (
    <PlaceChildPage
      back={
        schoolClass
          ? { href: getClassPath(schoolClass.id), label: schoolClass.name }
          : { href: "/today", label: t("Today") }
      }
      className="gap-9"
      title={
        <span className="flex items-center gap-4">
          <Face className="size-12 text-base tracking-normal" initials={name.initials} />
          <span className="min-w-0 wrap-break-word">{name.full}</span>
        </span>
      }
    >
      {/* On a phone what everyone must know comes first, and the family last. */}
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
        </div>
        {may.seeFamily && (
          <div className="lg:col-start-2">
            <StudentFamily personId={personId} />
          </div>
        )}
      </div>
    </PlaceChildPage>
  );
}

function StudentSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} className="gap-9" title={<PendingTitle />}>
      <div aria-hidden="true" className="flex max-w-xl flex-col gap-4">
        <Skeleton className="h-4 w-24 rounded-sm" />
        <Skeleton className="h-4 rounded-sm" />
        <Skeleton className="h-4 rounded-sm" />
      </div>
    </PlaceChildPage>
  );
}

export default async function StudentPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<StudentSkeleton back={{ href: "/today", label: t("Today") }} />}>
      <Student {...props} />
    </Suspense>
  );
}
