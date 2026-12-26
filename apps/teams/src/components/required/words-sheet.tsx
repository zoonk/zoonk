"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MAX_NAME, type PartSheetProps } from "./part-sheet-contract";
import { type PartRow } from "./part-words";

const MAX_WORDS = 4000;

type WrittenId = Exclude<PartRow["id"], "answerer" | "otherAnswerer" | "policy" | "technicalLead">;

export function WordsSheet({
  busy,
  description,
  example,
  id,
  label,
  later,
  mayStayOnPaper,
  onClose,
  onSave,
  part,
  start = "",
}: PartSheetProps & {
  id: WrittenId;
  mayStayOnPaper: boolean;
  /** What the company said of it already, for a field that would be empty. */
  start?: string;
}) {
  const t = useExtracted();
  const field = useId();
  const before = part.words[id] ?? "";
  const [words, setWords] = useState(before || start);
  const [isOnPaper, setIsOnPaper] = useState(mayStayOnPaper && before === "");

  const where = t({
    description:
      "Label of a field: where in a workplace people find a paper, such as a safety plan in a binder.",
    message: "Where people find it",
  });

  // It's read by whoever takes the course, so the place alone wouldn't say what's there.
  const toSaid = (said: string) =>
    isOnPaper
      ? t({
          description:
            "Shown to whoever takes a course, about a plan the company keeps on paper. {place} is where, in its own words, such as “the binder at the front desk”.",
          message: "On paper: {place}",
          values: { place: said },
        })
      : said;

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={words.trim() === "" && before === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() => onSave({ words: { [id]: words.trim() && toSaid(words.trim()) } })}
      title={label}
    >
      {example}
      {mayStayOnPaper && (
        <ChoiceChips>
          <ChoiceChip onPressedChange={() => setIsOnPaper(true)} pressed={isOnPaper}>
            {t({
              description:
                "A choice: a company keeps its plan in a binder or on a wall, and only says where.",
              message: "It’s on paper",
            })}
          </ChoiceChip>
          <ChoiceChip onPressedChange={() => setIsOnPaper(false)} pressed={!isOnPaper}>
            {t({
              description: "A choice: a company pastes the words of its plan.",
              message: "Paste it here",
            })}
          </ChoiceChip>
        </ChoiceChips>
      )}
      <label className="sr-only" htmlFor={field}>
        {isOnPaper ? where : label}
      </label>
      {isOnPaper ? (
        <Input
          id={field}
          maxLength={MAX_NAME}
          onChange={(event) => setWords(event.target.value)}
          placeholder={t({
            description: "An example of where a company keeps its safety plan.",
            message: "The binder at the front desk",
          })}
          value={words}
        />
      ) : (
        <Textarea
          className="min-h-32"
          id={field}
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          value={words}
        />
      )}
    </FactSheet>
  );
}
