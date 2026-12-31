import { SchoolCover } from "@/components/look/school-cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { readWeeks } from "./read-language";
import { classProgress } from "./week";
import { WeeklyAmount } from "./weekly-amount";

export async function LanguageClassCover({ classSubjectId }: { classSubjectId: string }) {
  const [answer, t] = await Promise.all([readWeeks(classSubjectId), getExtracted()]);

  if (answer.status !== "ready") {
    return null;
  }

  const report = answer.data;
  const [week] = report.weeks;

  if (!week) {
    return null;
  }

  const { count, done } = classProgress(week);

  const title = count
    ? t("{done} of {count} did it", { count: String(count), done: String(done) })
    : t("How many minutes a week?");

  const people = week.students.map(({ name, personId }) => ({ id: personId, name: name.full }));

  return (
    <SchoolCover
      title={title}
      ground="language"
      art={<CoverFaces people={people} />}
      fields={<WeeklyAmount classSubjectId={classSubjectId} report={report} />}
      actions={
        Boolean(count || report.next || !report.canTeach) && (
          <LearnLink className={buttonVariants()} href={`/classes/language/${classSubjectId}`}>
            {t("See who")}
          </LearnLink>
        )
      }
    />
  );
}
