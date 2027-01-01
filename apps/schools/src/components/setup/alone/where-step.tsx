"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { StatusRegion } from "@zoonk/learn/_components/status-region";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { StepBack } from "../step-back";
import { type FoundSchool, useOfficialSchools } from "../use-official-schools";

const MAX_LENGTH = 120;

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
  const own = typed.trim();

  return (
    <QuestionPage
      bar={
        schools.length === 0 && (
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={busy} disabled={!own} enter="host" form={id} type="submit">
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
      <form
        className="flex flex-col gap-4"
        id={id}
        onSubmit={(event) => {
          event.preventDefault();

          if (own && !busy) {
            onTyped(own);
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
              <ListRowButton disabled={busy} key={school.id} onClick={() => onListed(school)}>
                <ListRowContent>
                  <ListRowTitle>{school.name}</ListRowTitle>
                  {school.town && <ListRowDescription>{school.town}</ListRowDescription>}
                </ListRowContent>
              </ListRowButton>
            ))}
            <ListRowButton chevron={false} disabled={busy} onClick={() => onTyped(own)}>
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
      </form>
    </QuestionPage>
  );
}
