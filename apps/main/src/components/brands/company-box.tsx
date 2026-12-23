"use client";

import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useProblemBox } from "@zoonk/learner-web/company/problem-start";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { TOOL_BAR_CLASS_NAMES, ToolBar } from "../tools/tool-bar";
import { ToolNoteSlot } from "../tools/tool-note-slot";
import { ToolAttachmentsSlot } from "../tools/use-tool-attachments";

/**
 * A company's question answered on its public page, in words, a file or a link: the box of its own
 * site, drawn as the public site's bar. What's sent opens as what we understood.
 */
export function CompanyBox({
  companySlug,
  example,
  note,
}: {
  companySlug: string;
  example: string;
  /** The line under the box, whose place a refusal takes. */
  note: ReactNode;
}) {
  const t = useExtracted("publicGoal");
  const signUpHref = useSignUpHref();
  const { box, error } = useProblemBox({ companySlug });

  return (
    <div className="st-start flex flex-col gap-3" data-slot="company-box">
      <ToolBar bar>
        <ToolBox
          attachLabel={t("Add a file or link")}
          box={box}
          chips={<ToolAttachmentsSlot box={box} part="chips" standalone />}
          classNames={TOOL_BAR_CLASS_NAMES}
          example={example}
          label={t("I want to")}
          submit={t("Build my plan")}
        />
      </ToolBar>

      <ToolNoteSlot
        note={note}
        notices={<ToolAttachmentsSlot box={box} part="notices" standalone />}
        refused={error && <GoalErrorAlert error={error} signUpHref={signUpHref} />}
      />
    </div>
  );
}
