"use client";

import { MatchMisses } from "@zoonk/learn/_components/match-misses";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { type ActivityCheckedProps } from "../activity-renderer";
import { arrangeMatchColumns } from "./match-pairs-columns";
import { boardFromAnswer } from "./match-pairs-progress";

/** The pairs a match activity's answer first got wrong, said under its verdict. */
export function MatchPairsMisses({ answer, content }: ActivityCheckedProps<"matchPairs">) {
  const columns = arrangeMatchColumns(content.fields);

  return (
    <MatchMisses
      misses={boardFromAnswer(columns, answer)?.misses ?? []}
      renderCard={(side, index) => <LessonRichText text={columns[side][index]?.text ?? ""} />}
    />
  );
}
