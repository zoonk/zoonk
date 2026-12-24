"use client";

import { type PaperStudent } from "@zoonk/core/schools/marks/paper-facts";
import { nameOutcome } from "@zoonk/core/schools/marks/report-card";
import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { isMarked } from "@zoonk/core/schools/places/scale-values";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ResultText } from "./mark-text";

/** How their year ended, once the school shared it: the word for it, and what each subject added up to. */
export function MyYear({
  nameOf,
  scale,
  student,
  words,
}: {
  nameOf: (subjectId: string) => string;
  scale: SharedMarks["scale"];
  student: PaperStudent | undefined;
  words: Words;
}) {
  const { outcome = null, subjects = [] } = student ?? {};
  const ended = outcome && nameOutcome(outcome, words);
  const marked = isMarked(scale) ? subjects.filter(({ year }) => year !== null) : [];

  if (!ended && marked.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{words.year}</PageSectionTitle>
      {ended && <p className="text-lg font-medium text-balance">{ended}</p>}
      {marked.length > 0 && (
        <ListGroup>
          {marked.map(({ id, year }) => (
            <ListRow key={id}>
              <ListRowContent>
                <ListRowTitle>{nameOf(id)}</ListRowTitle>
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
