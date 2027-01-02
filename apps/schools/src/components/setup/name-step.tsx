"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type ChosenSchool } from "./chosen-school";
import { CountryRow } from "./country-row";
import { SchoolPick } from "./school-pick";
import { StepPage } from "./step-page";
import { type FoundSchool, useOfficialSchools } from "./use-official-schools";

/** The school's name. Whoever sees theirs in the official list is done, and any other name goes on just the same. */
export function NameStep({
  country,
  found,
  foundFor,
  name,
  onCountry,
  onNext,
  onPick,
  opening,
}: {
  country: string;
  /** What the list had for `foundFor` when the page was drawn. Null once the country is another one. */
  found: FoundSchool[] | null;
  foundFor: string;
  name: string;
  onCountry: (code: string) => void;
  onNext: (name: string) => void;
  onPick: (chosen: ChosenSchool) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const formId = useId();
  const [typed, setTyped] = useState(name);
  const schools = useOfficialSchools({ country, found, foundFor, typed });

  return (
    <StepPage
      // With schools to pick from, theirs is one more of them.
      bar={
        schools.length === 0 && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton
                disabled={!typed.trim() || opening}
                enter="host"
                form={formId}
                type="submit"
              >
                {t("Continue")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      // Whoever typed it on the page before this one has said what it's called.
      title={foundFor ? t("Which one is yours?") : t("What’s your school called?")}
    >
      <SchoolPick
        busy={opening}
        formId={formId}
        onOwn={onNext}
        onPick={({ id, name: listed, town }) => onPick({ from: "list", id, name: listed, town })}
        onType={setTyped}
        schools={schools}
        typed={typed}
      />
      <ListGroup>
        <CountryRow country={country} disabled={opening} onCountry={onCountry} />
      </ListGroup>
    </StepPage>
  );
}
