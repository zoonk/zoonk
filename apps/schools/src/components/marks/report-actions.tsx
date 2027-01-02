"use client";

import { getGradesPath, getPapersPath, getReportsPath } from "@/lib/school-paths";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { TermSelect } from "./term-select";

type Term = SeenGrades["terms"][number];

export function ReportActions({
  grades,
  term,
  words,
  readyToPrint,
  comments,
}: {
  grades: SeenGrades;
  term: Term;
  words: Words;
  readyToPrint: boolean;
  comments: string | null;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const router = useRouter();
  const { classId, classSubjectId, languages, papers, terms } = grades;
  const name = (one: Term) => readName({ language, languages, name: one.name });
  const path = { classId, subjectId: classSubjectId, termKey: term.key };

  const printHref =
    `${getPapersPath(classId)}?show=print&term=${encodeURIComponent(term.key)}` as const;

  const printLabel = papers === "left" ? t("Before the year closes") : t("Print");
  const showPrint = papers && readyToPrint && (papers === "left" || term.closedOn);

  return (
    <>
      {showPrint && (
        <LearnLink className={buttonVariants({ size: "bar", variant: "outline" })} href={printHref}>
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {/* Beside the term, its words would push out the way back on a phone. */}
          <span className="max-sm:sr-only">{printLabel}</span>
        </LearnLink>
      )}
      <TermSelect
        label={words.term}
        termKey={term.key}
        terms={terms.map((one) => ({ key: one.key, name: name(one) }))}
        onPick={({ termKey: key }) => router.replace(getReportsPath({ ...path, termKey: key }))}
      />
      <TaskHeaderMenu>
        <DropdownMenuItem render={<LearnLink href={getGradesPath(path)} />}>
          {words.marks}
        </DropdownMenuItem>
        {comments && (
          <DropdownMenuItem render={<LearnLink href={comments} />}>
            {t("Comments")}
          </DropdownMenuItem>
        )}
        {papers && !showPrint && (
          <DropdownMenuItem render={<LearnLink href={printHref} />}>
            {papers === "print" ? t("Closed report cards") : printLabel}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
    </>
  );
}
