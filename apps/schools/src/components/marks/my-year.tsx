"use client";

import { getSchoolSubject } from "@/lib/school-subject";
import { type PaperFacts, type PaperStudent } from "@zoonk/core/schools/marks/paper-facts";
import { nameOutcome } from "@zoonk/core/schools/marks/report-card";
import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SubjectGlyph } from "@zoonk/learn/_components/subject-label";
import { useExtracted } from "next-intl";
import { ResultText } from "./mark-text";

type Subject = PaperFacts["subjects"][number];

/** In place of a young student's year, when it's news their teacher gives them. */
export function YearForTeacher({ words }: { words: Words }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{words.year}</PageSectionTitle>
      <p className="text-lg font-medium text-balance">
        {t({
          description:
            "On a young student's page, in place of how their year ended, when they repeat the grade or have more to do.",
          message: "Your teacher will talk to you",
        })}
      </p>
    </PageSection>
  );
}

/** How their year ended, once the school shared it: the word for it, and what each subject added up to. */
export function MyYear({
  nameOf,
  scale,
  student,
  subjects,
  words,
}: {
  nameOf: (name: Subject["name"]) => string;
  scale: SharedMarks["scale"];
  student: PaperStudent | undefined;
  subjects: readonly Subject[];
  words: Words;
}) {
  const { outcome = null, subjects: own = [] } = student ?? {};
  const ended = outcome && nameOutcome(outcome, words);

  const marked = isMarked(scale)
    ? subjects.flatMap((subject) => {
        const year = own.find(({ id }) => id === subject.id)?.year ?? null;
        return year === null ? [] : [{ ...subject, year }];
      })
    : [];

  if (!ended && marked.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{words.year}</PageSectionTitle>
      {ended && <p className="text-lg font-medium text-balance">{ended}</p>}
      {marked.length > 0 && (
        <ListGroup>
          {marked.map(({ id, key, name, year }) => (
            <ListRow key={id}>
              <ListRowLeading>
                <SubjectGlyph subject={getSchoolSubject(key)} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{nameOf(name)}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing className="text-foreground text-base">
                <ResultText scale={scale} value={year} />
              </ListRowTrailing>
            </ListRow>
          ))}
        </ListGroup>
      )}
    </PageSection>
  );
}
