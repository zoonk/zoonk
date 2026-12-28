"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { PlusIcon, SchoolIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type ChosenSchool } from "./chosen-school";
import { CountryRow } from "./country-row";
import { StepPage } from "./step-page";
import { type FoundSchool, useOfficialSchools } from "./use-official-schools";

const MAX_LENGTH = 120;
/** As many as the list shows, so theirs may be past them. */
const FULL = 6;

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
  const [picked, setPicked] = useState<string | null>(null);
  const schools = useOfficialSchools({ country, found, foundFor, typed });
  const own = typed.trim();

  function pick(school: FoundSchool) {
    setPicked(school.id);
    onPick({ from: "list", id: school.id, name: school.name, town: school.town });
  }

  function goOn() {
    if (own && !opening) {
      onNext(own);
    }
  }

  return (
    <StepPage
      // With schools to pick from, theirs is one more of them.
      bar={
        schools.length === 0 && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton disabled={!own || opening} enter="host" form={formId} type="submit">
                {t("Continue")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        )
      }
      // Whoever typed it on the page before this one has said what it's called.
      title={foundFor ? t("Which one is yours?") : t("What’s your school called?")}
    >
      <form
        className="flex flex-col gap-4"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          goOn();
        }}
      >
        <InputGroup className="keep-touch-size h-14 rounded-xl">
          <InputGroupAddon>
            <SearchIcon aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t("Your school’s name")}
            autoComplete="organization"
            autoFocus
            className="text-lg md:text-lg"
            enterKeyHint="next"
            maxLength={MAX_LENGTH}
            onChange={(event) => setTyped(event.target.value)}
            spellCheck={false}
            value={typed}
          />
        </InputGroup>
        <StatusRegion className="sr-only">
          {schools.length > 0 &&
            t("{count, plural, one {# school} other {# schools}}", { count: schools.length })}
        </StatusRegion>
        {schools.length > 0 && (
          <ListGroup>
            {schools.map((school) => (
              <ListRowButton
                aria-busy={opening && picked === school.id}
                disabled={opening}
                key={school.id}
                onClick={() => pick(school)}
              >
                <ListRowIcon>
                  <SchoolIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{school.name}</ListRowTitle>
                  {school.town && <ListRowDescription>{school.town}</ListRowDescription>}
                </ListRowContent>
              </ListRowButton>
            ))}
            <ListRowButton chevron={false} disabled={opening} onClick={goOn}>
              <ListRowIcon>
                <PlusIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description: "Under the schools a country lists, for one that isn't there.",
                    message: "Add “{name}”",
                    values: { name: own },
                  })}
                </ListRowTitle>
              </ListRowContent>
            </ListRowButton>
          </ListGroup>
        )}
        {schools.length === FULL && (
          <p className="text-muted-foreground text-sm">
            {t({
              description:
                "Under a full list of schools with the name somebody typed, when theirs isn't one of them.",
              message: "Not here? Type the town too.",
            })}
          </p>
        )}
      </form>
      <ListGroup>
        <CountryRow country={country} disabled={opening} onCountry={onCountry} />
      </ListGroup>
    </StepPage>
  );
}
