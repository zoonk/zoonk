import { SchoolOnly } from "@/components/app/school-only";
import { ReadPage } from "@/components/library/page-skeleton";
import { TeacherFile } from "@/components/library/teacher-file";
import { canUseLibrary } from "@/lib/can-open";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPlanPath } from "@/lib/school-paths";
import { getFileClasses } from "@zoonk/core/schools/library/get-library";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("A lesson from your own file") };
}

type Search = Pick<PageProps<"/[lang]/library/from-file">, "searchParams">;

async function FromFile({ schoolId, searchParams }: Search & { schoolId: string }) {
  const [answer, language, query] = await Promise.all([
    getFileClasses({ schoolId }),
    getAppLocale(),
    searchParams,
  ]);

  const { classes: all, languages } = readyOrMissing(answer);
  const openedFrom = readId(query.class);
  const classes = openedFrom ? all.filter(({ classId }) => classId === openedFrom) : all;

  const read = (name: Record<string, string>) => readName({ language, languages, name });

  const [first, ...others] = classes.map(
    ({ className, classId, classSubjectId, gradeKey, gradeName, isOneOfSeveral, subjectName }) => {
      const isShared = classes.filter((one) => one.classId === classId).length > 1;
      const grade = isOneOfSeveral ? [read(gradeName)] : [];

      return {
        classSubjectId,
        gradeKey,
        name: [className, ...(isShared ? [read(subjectName), ...grade] : [])].join(", "),
      };
    },
  );

  return first ? (
    <TeacherFile
      back={
        openedFrom === undefined
          ? undefined
          : { href: getClassPlanPath(openedFrom), label: classes[0]?.className ?? "" }
      }
      classes={[first, ...others]}
      startsWith={query.from === "topic" ? "topic" : "file"}
    />
  ) : (
    notFound()
  );
}

export default function FromFilePage({ searchParams }: Search) {
  return (
    <ReadPage from="library">
      <SchoolOnly can={canUseLibrary} next="/library/from-file">
        {({ school }) => <FromFile schoolId={school.id} searchParams={searchParams} />}
      </SchoolOnly>
    </ReadPage>
  );
}
