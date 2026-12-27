"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { GraduationCapIcon, PlusIcon, SchoolIcon, SearchIcon, UserIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ChosenSchool } from "./new-school";
import { StepPage } from "./step-page";
import { type FoundSchool, useOfficialSchools } from "./use-official-schools";

/** "Portland, OR · United States": the town as its people write it, then the country. */
function useWhere() {
  const locale = useAppLocale();
  const countries = new Intl.DisplayNames(locale, { type: "region" });

  return ({ place, town }: Pick<FoundSchool, "place" | "town">) =>
    [town, countries.of(place.slice(0, 2))].filter(Boolean).join(" · ");
}

export function SearchStep({
  name,
  onAlone,
  onMissing,
  onPick,
  opening,
}: {
  name: string;
  onAlone: (name: string) => void;
  onMissing: (typed: string, isUniversity: boolean) => void;
  onPick: (chosen: ChosenSchool) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const toWhere = useWhere();
  const [typed, setTyped] = useState(name);
  const [picked, setPicked] = useState<string | null>(null);
  const schools = useOfficialSchools(typed);
  const [first] = schools;

  function pick(school: FoundSchool) {
    setPicked(school.id);
    onPick({ from: "list", id: school.id, name: school.name, town: toWhere(school) });
  }

  return (
    <StepPage title={t("What’s your school called?")}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();

          if (first && !opening) {
            pick(first);
          }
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
            enterKeyHint="search"
            onChange={(event) => setTyped(event.target.value)}
            spellCheck={false}
            value={typed}
          />
        </InputGroup>
        <StatusRegion className="sr-only">
          {schools.length > 0 &&
            t("{count, plural, one {# school} other {# schools}}", { count: schools.length })}
        </StatusRegion>
        <ListGroup>
          {schools.map((school, index) => (
            <ListRowButton
              aria-busy={opening && picked === school.id}
              className={index === 0 ? "data-first:before:bg-muted" : undefined}
              data-first={index === 0 || undefined}
              disabled={opening}
              key={school.id}
              onClick={() => pick(school)}
            >
              <ListRowIcon>
                <SchoolIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{school.name}</ListRowTitle>
                <ListRowDescription>{toWhere(school)}</ListRowDescription>
              </ListRowContent>
            </ListRowButton>
          ))}
          <ListRowButton disabled={opening} onClick={() => onMissing(typed.trim(), false)}>
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("My school isn’t here")}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
          <ListRowButton disabled={opening} onClick={() => onMissing(typed.trim(), true)}>
            <ListRowIcon>
              <GraduationCapIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("It’s a university or a college")}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
          <ListRowButton
            disabled={opening}
            onClick={() =>
              onAlone(
                t({
                  description:
                    "The name a teacher alone starts with in place of a school's. They can change it.",
                  message: "My classes",
                }),
              )
            }
          >
            <ListRowIcon>
              <UserIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "A teacher who sets this up for their own classes, with no school behind them.",
                  message: "It’s just me and my students",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        </ListGroup>
      </form>
    </StepPage>
  );
}
