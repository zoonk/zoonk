"use client";

import { type PaperFacts, type PaperStudent } from "@zoonk/core/schools/marks/paper-facts";
import { toReportCard } from "@zoonk/core/schools/marks/report-card";
import { ReportCard } from "@zoonk/print/documents/report-card";
import { getPaper } from "@zoonk/utils/paper-size";

/** One student's official report card, as their place prints it. */
export function ReportPaper({
  facts,
  student,
  termKey,
}: {
  facts: PaperFacts;
  student: PaperStudent;
  termKey: string | null;
}) {
  return (
    <ReportCard
      {...toReportCard({ facts, student, termKey })}
      id={student.enrollmentId}
      lang={facts.language}
      paper={getPaper(facts.place)}
      school={{ crest: facts.crestUrl ?? undefined, name: facts.schoolName }}
    />
  );
}
