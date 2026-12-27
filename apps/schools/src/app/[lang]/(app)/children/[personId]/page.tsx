import { SignInGate } from "@/components/app/sign-in-gate";
import { Face } from "@/components/class/face";
import { SaidAway } from "@/components/family/said-away";
import { ShownPage } from "@/components/family/shown-page";
import { TellAbsence } from "@/components/family/tell-absence";
import { TheirTeachers } from "@/components/family/write-to-teacher";
import { StudentDays } from "@/components/student/student-days";
import { StudentNotes } from "@/components/student/student-notes";
import { getChildPath, getReportPath } from "@/lib/family-paths";
import { getChildren, getTeachers } from "@zoonk/core/schools/families/get-family";
import { getSharedMarks } from "@zoonk/core/schools/marks/get-marks";
import { getNotes } from "@zoonk/core/schools/notes/get-notes";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { ChartNoAxesColumnIcon, ContactRoundIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/children/[personId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

/** What a teacher wrote for the family too. */
async function Notes({ name, personId }: { name: string; personId: string }) {
  const answer = await getNotes({ personId });

  return answer.status === "ready" && answer.data.notes.length > 0 ? (
    <StudentNotes {...answer.data} canWrite={false} name={name} personId={personId} />
  ) : null;
}

async function Child({ params }: Pick<Props, "params">) {
  const [t, locale, { personId }] = await Promise.all([getExtracted(), getAppLocale(), params]);

  if (!isUuid(personId)) {
    notFound();
  }

  const [children, mine] = await Promise.all([getChildren(), getMySchools()]);

  if (children.status === "signedOut") {
    return <SignInGate next={getChildPath(personId)} />;
  }

  const child =
    children.status === "ready" ? children.data.find(({ id }) => id === personId) : undefined;

  if (!child) {
    notFound();
  }

  const school = mine?.schools.find(({ id }) => id === child.schoolId);

  const [teachers, report] = await Promise.all([
    getTeachers({ personId }),
    getSharedMarks({ personId }),
  ]);

  const { languages } = findPlace({ code: school?.place ?? "default" });

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      className="gap-10"
      measure="column"
      title={
        <span className="flex items-center gap-4">
          <Face className="size-12 text-base tracking-normal" initials={child.initials} />
          <span className="min-w-0 wrap-break-word">{child.name}</span>
        </span>
      }
    >
      <div className="flex flex-col items-start gap-4">
        <TellAbsence name={child.name} personId={personId} today={child.today.day} />
        {child.saidAway.length > 0 && (
          <SaidAway days={child.saidAway} personId={personId} today={child.today.day} />
        )}
      </div>
      <StudentDays personId={personId} />
      <Suspense fallback={null}>
        <ShownPage personId={personId} />
      </Suspense>
      <Suspense fallback={null}>
        <Notes name={child.name} personId={personId} />
      </Suspense>
      <TheirTeachers
        personId={personId}
        teachers={
          teachers.status === "ready"
            ? teachers.data.map((teacher) => ({
                ...teacher,
                subject:
                  teacher.subject &&
                  readName({ language: locale, languages, name: teacher.subject }),
              }))
            : []
        }
      />
      <ListGroup>
        {report.status === "ready" && report.data && (
          <ListRowLink href={getReportPath(personId)}>
            <ListRowIcon>
              <ChartNoAxesColumnIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "The title of a family's page with how their child is doing at school.",
                  message: "How {name} is doing",
                  values: { name: child.name },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        )}
        <ListRowLink href={`${getChildPath(personId)}/family`}>
          <ListRowIcon>
            <ContactRoundIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Your family")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </PlaceChildPage>
  );
}

function ChildSkeleton({ label }: { label: string }) {
  return (
    <PlaceChildPage
      back={{ href: "/today", label }}
      className="gap-10"
      measure="column"
      title={<PendingTitle />}
    >
      <div aria-hidden="true" className="flex flex-col gap-4">
        <Skeleton className="h-11 w-48 rounded-lg" />
        <Skeleton className="h-28 rounded-lg" />
      </div>
    </PlaceChildPage>
  );
}

export default async function ChildPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<ChildSkeleton label={t("Today")} />}>
      <Child params={params} />
    </Suspense>
  );
}
