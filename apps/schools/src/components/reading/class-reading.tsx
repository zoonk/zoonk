"use client";

import { type ClassReading } from "@zoonk/core/schools/reading/see-class-reading";
import { type NamedAssignment } from "@zoonk/core/schools/work/get-class-work";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { FaceStack } from "../class/face";

/** What was hard for several, so it can be taught to everyone. */
export function HardWords({
  hard,
  students,
}: {
  hard: ClassReading["hard"];
  students: NamedAssignment["students"];
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "Words several students misread.", message: "Hard for several" })}
      </PageSectionTitle>
      <ListGroup>
        {hard.map(({ personIds, word }) => {
          const people = students.filter(({ personId }) => personIds.includes(personId));

          return (
            <ListRow className="py-1.5" key={word}>
              <ListRowContent>
                <ListRowTitle>{word}</ListRowTitle>
              </ListRowContent>
              <FaceStack
                people={people.map(({ name, personId }) => ({
                  initials: name.initials,
                  key: personId,
                }))}
              />
              <span className="sr-only">{people.map(({ name }) => name.short).join(", ")}</span>
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}

/** Where most students of this grade are, with who measured it. */
export function UsualPace({ range }: { range: NonNullable<ClassReading["range"]> }) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {t(
        "Half the students of this grade read {from, number} to {to, number} words a minute at this time of year.",
        { from: range.from, to: range.to },
      )}{" "}
      <a className="underline" href={range.source} rel="noreferrer" target="_blank">
        {t({ description: "[link] Opens the study a number comes from.", message: "Source" })}
      </a>
    </p>
  );
}

/** What a teacher should know of every number here, until it has been tried on children. */
export function BeingTested() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {t({
        description:
          "Under how fast each child read aloud, for their teacher. It's true of our tests.",
        message:
          "We’re still testing this. It has only heard adults, so listen yourself before you rely on a number.",
      })}
    </p>
  );
}

/** One student's reading in a row: how fast, and how much of it was read right. */
export function PaceMark({ reading }: { reading: ClassReading["students"][number]["reading"] }) {
  const t = useExtracted();
  const locale = getFormattingLocale(useAppLocale());

  if (!reading) {
    return t({
      description: "A child read aloud and no number could be given, or they read to a person.",
      message: "No number",
    });
  }

  const accuracy = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    style: "percent",
  }).format(reading.accuracy);

  return (
    <span className="flex items-baseline gap-4 tabular-nums">
      <span className="text-foreground font-medium">
        {t({
          description: "How fast a child reads, short for a row: {pace} words a minute.",
          message: "{pace, number} a minute",
          values: { pace: reading.pace },
        })}
      </span>
      <span>
        {t({
          description: "How much of a text a child read right, such as 96% right.",
          message: "{accuracy} right",
          values: { accuracy },
        })}
      </span>
    </span>
  );
}
