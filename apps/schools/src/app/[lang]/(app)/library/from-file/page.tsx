import { SchoolOnly } from "@/components/app/school-only";
import { ReadPage } from "@/components/library/page-skeleton";
import { TeacherFile } from "@/components/library/teacher-file";
import { canUseLibrary } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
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

async function FromFile({ schoolId }: { schoolId: string }) {
  const [answer, language] = await Promise.all([getFileClasses({ schoolId }), getAppLocale()]);
  const { classes, languages } = readyOrMissing(answer);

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

  return first ? <TeacherFile classes={[first, ...others]} /> : notFound();
}

export default function FromFilePage() {
  return (
    <ReadPage from="library">
      <SchoolOnly can={canUseLibrary} next="/library/from-file">
        {({ school }) => <FromFile schoolId={school.id} />}
      </SchoolOnly>
    </ReadPage>
  );
}
