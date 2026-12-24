"use client";

import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PrintArea } from "@zoonk/print/print-area";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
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
    <PlaceChildPage
      actions={
        <Button onClick={() => globalThis.print()} size="bar" variant="outline">
          <PrinterIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "[button] Prints report cards.", message: "Print" })}
        </Button>
      }
      back={{ href: backTo, label: student.name }}
      title={paper.words.reportCard}
    >
      <PrintArea onScreen="paper">
        <ReportPaper
          facts={paper}
          student={student}
          termKey={isYearly ? null : (terms[0]?.key ?? null)}
        />
      </PrintArea>
    </PlaceChildPage>
  );
}
