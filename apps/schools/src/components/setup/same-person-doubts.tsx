"use client";

import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Doubt = SeenImport["doubts"]["samePerson"][number];

/** A long list opens a page of them at a time. */
const SHOWN = 10;

function usePersonLine() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({ birthDate, classes, isHere, name }: Doubt["people"][number]) =>
    [
      name,
      ...classes,
      birthDate && formatDate(birthDate, "row", { year: "always" }),
      isHere &&
        t({
          description:
            "Beside someone the school already had, next to someone in the new list who may be them.",
          message: "already here",
        }),
    ]
      .filter(Boolean)
      .join(", ");
}

/** Never joined on a name alone: only someone who knows them can say. */
export function SamePersonDoubts({
  doubts,
  onAnswer,
}: {
  doubts: Doubt[];
  onAnswer: (answers: Partial<ListAnswers>) => void;
}) {
  const t = useExtracted();
  const toLine = usePersonLine();
  const [shown, setShown] = useState(SHOWN);

  if (doubts.length === 0) {
    return null;
  }

  const say = (id: string, isSame: boolean) => onAnswer({ samePerson: { [id]: isSame } });

  return (
    <PageSection>
      <PageSectionTitle>{t("Are these the same person?")}</PageSectionTitle>
      <ListGroup>
        {doubts.slice(0, shown).map(({ id, people }) => {
          const [first, ...others] = [...new Set(people.map((person) => toLine(person)))];

          return (
            <ListRow className="items-center" key={id}>
              <ListRowContent className="py-2.5">
                <ListRowTitle>{first}</ListRowTitle>
                {others.map((line) => (
                  <ListRowDescription key={line}>{line}</ListRowDescription>
                ))}
                {others.length === 0 && (
                  <ListRowDescription>
                    {t("{count, plural, one {# line} other {# lines}} of your list", {
                      count: people.length,
                    })}
                  </ListRowDescription>
                )}
              </ListRowContent>
              <Button
                aria-label={t("No, {person} isn’t one person", { person: first ?? "" })}
                onClick={() => say(id, false)}
                variant="outline"
              >
                {t({
                  description: "[pass-option] An answer to a question on the screen.",
                  message: "No",
                })}
              </Button>
              <Button
                aria-label={t("Yes, {person} is one person", { person: first ?? "" })}
                onClick={() => say(id, true)}
                variant="outline"
              >
                {t({
                  description: "[pass-option] An answer to a question on the screen.",
                  message: "Yes",
                })}
              </Button>
            </ListRow>
          );
        })}
      </ListGroup>
      {doubts.length > shown && (
        <Button
          className="self-start"
          edge="start"
          onClick={() => setShown(shown + SHOWN)}
          variant="ghost"
        >
          {t("Show more")}
        </Button>
      )}
    </PageSection>
  );
}
