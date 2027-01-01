import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { SubjectPicture } from "@/components/look/picture";
import { SubjectRow } from "@/components/look/subject-row";
import { ClassWorkList, NothingGiven } from "@/components/work/class-work-list";
import { getClassReportPath } from "@/lib/class-paths";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath, getClassWorkPath, getGivePath } from "@/lib/school-paths";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassWork, getClassWork } from "@zoonk/core/schools/work/get-class-work";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChartNoAxesColumnIcon, PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/work">;

/** More than a screen of cards, so a class with several subjects shows one at a time. */
const MANY = 12;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[class-work] Everything a class was given to do.",
      message: "Their work",
    }),
  };
}

/** The subjects something was given in, and the one somebody came from. */
function WorkSubjects({
  classId,
  current,
  given: { languages, subjects, work },
}: {
  classId: string;
  current: string | null;
  given: ClassWork;
}) {
  const t = useExtracted();
  const language = useAppLocale();

  return (
    <SubjectRow
      current={current}
      label={t("Subjects")}
      subjects={subjects
        .filter(
          ({ id }) => id === current || work.some(({ classSubjectId }) => classSubjectId === id),
        )
        .map(({ id, key, name }) => ({
          href: getClassWorkPath(classId, id === current ? undefined : id),
          id,
          name: readName({ language, languages, name }),
          picture: <SubjectPicture languages={languages} subjectKey={key} />,
        }))}
    />
  );
}

async function Work({ params, searchParams }: Props) {
  const [t, { classId }, query] = await Promise.all([getExtracted(), params, searchParams]);
  const gradeKey = typeof query.grade === "string" ? query.grade : null;
  const asked = readId(query.subject);
  const answer = await getClassWork({ classId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassWorkPath(classId, asked, gradeKey)} />;
  }

  const given = readyOrMissing(answer);
  const { className, hasLessons, mayGive, paths, subjects, today, work } = given;
  const isLong = work.length > MANY && subjects.length > 1;
  const subjectId = subjects.find(({ id }) => id === asked)?.id;
  const current = isLong ? (subjectId ?? null) : null;

  const isShown = ({ classSubjectId }: { classSubjectId: string }) =>
    !current || classSubjectId === current;

  const shown = work.filter((one) => isShown(one));
  const shownPaths = paths.filter((one) => isShown(one));
  const hasWork = shown.length > 0 || shownPaths.length > 0;

  return (
    <PlaceChildPage
      action={
        mayGive &&
        hasWork && (
          <LearnLink
            className={buttonVariants({ size: "lg" })}
            href={getGivePath({ classId, subjectId })}
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {hasLessons
              ? t({
                  description: "[button] A teacher gives a class something to do.",
                  message: "Give work",
                })
              : t("New test")}
          </LearnLink>
        )
      }
      actions={
        work.length > 0 && (
          <LearnLink
            className={buttonVariants({ edge: "end", size: "bar", variant: "ghost" })}
            href={getClassReportPath(classId, { subjectId })}
          >
            <ChartNoAxesColumnIcon aria-hidden="true" data-icon="inline-start" />
            {t({
              description: "One page about what a class did in a term and what it knows.",
              message: "Class report",
            })}
          </LearnLink>
        )
      }
      back={{ href: getClassPath(classId, subjectId, gradeKey), label: className }}
      title={
        hasLessons
          ? t({
              description: "[class-work] Everything a class was given to do.",
              message: "Their work",
            })
          : t("Tests")
      }
    >
      {isLong && <WorkSubjects classId={classId} current={current} given={given} />}
      {hasWork ? (
        <ClassWorkList classId={classId} paths={shownPaths} today={today} work={shown} />
      ) : (
        <NothingGiven
          classId={classId}
          hasLessons={hasLessons}
          mayGive={mayGive}
          subjectId={subjectId}
        />
      )}
    </PlaceChildPage>
  );
}

export default function ClassWorkPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Work {...props} />
    </Suspense>
  );
}
