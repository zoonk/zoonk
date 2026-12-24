"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { AnswererPart, OtherPersonPart, type Part } from "./colleague-parts";
import { endColleagueAction } from "./practice-actions";
import { usePracticeAction } from "./use-practice-action";

function DoneButton({ company, label, runId }: { company: string; label: string; runId: string }) {
  const end = usePracticeAction();

  return (
    <TaskMainButton
      busy={end.isBusy}
      onClick={() => end.run(() => endColleagueAction({ company, runId }))}
    >
      {label}
    </TaskMainButton>
  );
}

type InCompany = { company: string; runId: string };

export function ColleaguePlays({
  company,
  part,
  partner,
  runId,
}: InCompany & { part: Part; partner: string | null }) {
  const t = useExtracted();

  return (
    <OtherPersonPart
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <DoneButton
          company={company}
          label={t({
            description: "A button. Whoever plays the customer ends the practice.",
            message: "Hang up",
          })}
          runId={runId}
        />
      }
      part={part}
      partner={partner}
    />
  );
}

export function ColleagueAnswers({
  company,
  practice,
  runId,
}: InCompany & { practice: SeenPractice }) {
  const t = useExtracted();

  return (
    <AnswererPart
      exitHref={getCompanyPath(company, "/practice")}
      footer={
        <DoneButton
          company={company}
          label={t({
            description: "A button. Ends a practice two colleagues did together.",
            message: "We’re done",
          })}
          runId={runId}
        />
      }
      partner={practice.partner}
      practice={practice}
    />
  );
}
