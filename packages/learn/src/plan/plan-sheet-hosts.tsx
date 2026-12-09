"use client";

import { ExamDateHost } from "./plan-exam-date";
import { ChooseFocusHost } from "./plan-focus";

export function PlanSheetHosts({ children }: { children: React.ReactNode }) {
  return (
    <ExamDateHost>
      <ChooseFocusHost>{children}</ChooseFocusHost>
    </ExamDateHost>
  );
}
