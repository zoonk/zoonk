"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { SchoolPick } from "../school-pick";
import { StepBack } from "../step-back";
import { type FoundSchool, useOfficialSchools } from "../use-official-schools";

export type TeachingPlace =
  | { from: "list"; officialSchoolId: string }
  | { from: "typed"; name: string; town: string | null };

/** The country's official list first, and whatever they typed for a school that isn't in it. */
export function WhereStep({
  busy,
  country,
  line,
  name,
  onBack,
  onListed,
  onTyped,
}: {
  busy: boolean;
  country: string;
  /** Why they're asked again, when they are. */
  line: string | null;
  name: string;
  onBack?: () => void;
  onListed: (school: FoundSchool) => void;
  /** One that isn't in the list is asked its town next. */
  onTyped: (name: string) => void;
}) {
  const t = useExtracted();
  const id = useId();
  const [typed, setTyped] = useState(name);
  const schools = useOfficialSchools({ country, found: null, foundFor: "", typed });

  return (
    <QuestionPage
      bar={
        schools.length === 0 && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                busy={busy}
                disabled={!typed.trim()}
                enter="host"
                form={id}
                type="submit"
              >
                {t("Continue")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      line={line}
      picture={getKindPicture("school")}
      title={t("Where do you teach?")}
      top={onBack && <StepBack onBack={onBack} />}
    >
      <SchoolPick
        busy={busy}
        formId={id}
        onOwn={onTyped}
        onPick={onListed}
        onType={setTyped}
        schools={schools}
        typed={typed}
      />
    </QuestionPage>
  );
}
