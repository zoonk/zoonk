"use client";

import { type SeenCouncil } from "@zoonk/core/schools/marks/council";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getPassShare, isMarked, toShare } from "@zoonk/core/schools/places/scale-values";
import { Minutes } from "@zoonk/print/documents/minutes";
import { PrintNow } from "@zoonk/print/print-now";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getPaper } from "@zoonk/utils/paper-size";
import { useMarkText } from "./mark-text";

type Student = SeenCouncil["students"][number];
type Decision = NonNullable<Student["decision"]>["is"];

/** The minutes write themselves: who was there, what was decided about each student and why, to sign. */
export function CouncilMinutes({
  council: { className, languages, place, schoolName, students, today, words, yearName },
  onDone,
  outcomeWords,
}: {
  council: SeenCouncil;
  onDone: () => void;
  outcomeWords: Record<Decision, string>;
}) {
  const [language = "en"] = languages;
  const toText = useMarkText(language);

  /** The subjects under the line, which are what the decision is about. */
  const sayUnder = ({ scale, subjects }: Student): string => {
    const line = isMarked(scale) ? getPassShare(scale) : null;

    return subjects
      .filter(
        ({ value }) =>
          isMarked(scale) && line !== null && value !== null && toShare({ scale, value }) < line,
      )
      .map(({ name, value }) => {
        const key =
          scale?.kind === "levels"
            ? (scale.levels.find((level) => level.value === value)?.key ?? null)
            : value;

        return `${readName({ language, languages, name })} ${toText(scale, key)}`;
      })
      .join(", ");
  };

  const decided = students.flatMap(({ decision, name, ...student }) =>
    decision ? [{ decision, name: name.full, student: { ...student, decision, name } }] : [],
  );

  const day = formatIsoDate({
    isoDate:
      decided
        .map(({ decision }) => decision.on)
        .toSorted()
        .at(-1) ?? today,
    locale: language,
    role: "sentence",
    today: "",
    year: "always",
  });

  return (
    <PrintNow onDone={onDone}>
      <Minutes
        decisions={decided.map(({ decision, name, student }) => ({
          decision: outcomeWords[decision.is],
          facts: sayUnder(student),
          name,
          reason: decision.why,
        }))}
        details={[`${className} · ${yearName}`, day]}
        id="minutes"
        lang={language}
        paper={getPaper(place)}
        present={[...new Set(decided.flatMap(({ decision }) => decision.present))]}
        school={{ name: schoolName }}
        title={words.council}
        words={{ present: words.present, reason: words.reason }}
      />
    </PrintNow>
  );
}
