"use client";

import { type SharedMarks } from "@zoonk/core/schools/marks/shared-marks";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getPassMark, isMarked } from "@zoonk/core/schools/places/scale-values";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSubjectPicture } from "../look/kind-stickers";
import { ResultText } from "./mark-text";

type Term = SharedMarks["terms"][number];
type Shared = Pick<SharedMarks, "paper" | "scale">;

/** The term these marks are from, and what the place asks to pass. */
export function TermHeading({
  shared: { paper, scale },
  term,
  words,
}: {
  shared: Shared;
  term: Term;
  /** Null under a term that said it already. */
  words: Words | null;
}) {
  const locale = useAppLocale();
  const pass = words && isMarked(scale) ? getPassMark(scale) : null;

  return (
    <PageSectionHeader>
      <PageSectionTitle>
        {readName({ language: locale, languages: paper.languages, name: term.name })}
      </PageSectionTitle>
      {words && pass !== null && (
        <PageSectionDetail className="flex items-baseline gap-1.5 font-sans">
          {words.passMark}
          <ResultText isInColumn={false} scale={scale} value={pass} />
        </PageSectionDetail>
      )}
    </PageSectionHeader>
  );
}

/** One term's marks, a subject to a row. Nothing where a term has no mark for a whole subject. */
export function TermMarks({
  children,
  shared,
  term,
  words,
}: {
  /** Under them, in the same list. */
  children?: React.ReactNode;
  shared: Shared;
  term: Term;
  words: Words | null;
}) {
  const locale = useAppLocale();
  const { paper } = shared;

  const marked = term.subjects.filter(
    ({ gradeKey, value }) => value !== null && isMarked(paper.scales[gradeKey] ?? null),
  );

  if (marked.length === 0) {
    return children ? <ListGroup>{children}</ListGroup> : null;
  }

  return (
    <PageSection>
      <TermHeading shared={shared} term={term} words={words} />
      <ListGroup>
        {marked.map(({ gradeKey, id, key, name, value }) => (
          <PictureRow
            key={id}
            picture={getSubjectPicture({ languages: paper.languages, subjectKey: key })}
            title={readName({ language: locale, languages: paper.languages, name })}
          >
            <span className="text-foreground text-base">
              <ResultText scale={paper.scales[gradeKey] ?? null} value={value} />
            </span>
          </PictureRow>
        ))}
        {children}
      </ListGroup>
    </PageSection>
  );
}
