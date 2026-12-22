"use client";

import { MAX_COURSE_WORDS } from "@zoonk/core/brands/problems/brand-request-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { COMPANY_BOX_CLASSES, CompanyBoxButton } from "@zoonk/learn/company/problem-box";
import { ComposerBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useWriteCourse } from "./use-write-course";

/** The box customers use, from the company's side: what people will be able to do. */
export function CourseBox() {
  const t = useExtracted();
  const language = useAppLocale();
  const { starting, write } = useWriteCourse();
  const [teamOnly, setTeamOnly] = useState(false);

  const goal = useGoalFieldAction({
    onSend: (words) => {
      if (words.length > MAX_COURSE_WORDS) {
        showErrorToast(t("Say it in one short line."));
      } else {
        write({ language, teamOnly, words });
      }
    },
  });

  return (
    <ComposerBox
      autoFocusOnPointer
      classNames={{
        ...COMPANY_BOX_CLASSES,
        controls: `${COMPANY_BOX_CLASSES.controls} justify-between`,
      }}
      example={t({
        description:
          "The empty box's example on a company's New course page, after “People will be able to”. It fits any product.",
        message: "set it up in five minutes…",
      })}
      goal={goal}
      label={t("People will be able to")}
      readOnly={starting}
    >
      <Toggle
        className="ms-3"
        disabled={starting}
        onPressedChange={setTeamOnly}
        pressed={teamOnly}
        variant="outline"
      >
        <LockIcon aria-hidden="true" />
        {t({
          description: "A switch: only the company's own people can open the new course.",
          message: "Team only",
        })}
      </Toggle>
      <CompanyBoxButton
        busy={starting}
        label={t({ description: "Starts writing a new course.", message: "Write it" })}
      />
    </ComposerBox>
  );
}
