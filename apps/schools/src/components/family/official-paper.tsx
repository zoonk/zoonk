"use client";

import { PaperPage } from "@/components/app/paper-page";
import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { useExtracted } from "next-intl";
import { notFound } from "next/navigation";
import { ReportPaper } from "../marks/paper-view";

/** The report card as the school prints it, with what this family was shown and nothing else. */
export function OfficialPaper({ backTo, marks }: { backTo: string; marks: SharedMarks }) {
  const t = useExtracted();
  const { paper, terms } = marks;
  const [student] = paper.students;

  if (!student) {
    notFound();
  }

  const isYearly = paper.template.every === "year";

  return (
    <PaperPage
      back={{ href: backTo, label: student.name }}
      print={t({ description: "Prints report cards.", message: "Print" })}
      title={paper.words.reportCard}
    >
      <ReportPaper
        facts={paper}
        student={student}
        termKey={isYearly ? null : (terms[0]?.key ?? null)}
      />
    </PaperPage>
  );
}
