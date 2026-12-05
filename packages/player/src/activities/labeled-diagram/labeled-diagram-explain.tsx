"use client";

import { useExtracted } from "next-intl";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";
import { diagramMixUps } from "./labeled-diagram-model";
import { SpotNumber } from "./spot-number";

/** Why each name the learner mixed up belongs on the other spot. */
export function LabeledDiagramExplain({ answer, content }: ActivityCheckedProps<"labeledDiagram">) {
  const t = useExtracted();

  return (
    <ExplainLines>
      {diagramMixUps({ answer, fields: content.fields }).map((mixUp) => (
        <ExplainLine
          key={mixUp.slot.key}
          lead={<SpotNumber number={mixUp.slot.number} state="incorrect" />}
          note={mixUp.feedback}
        >
          <span className="text-muted-foreground font-normal line-through">
            <span className="sr-only">{t("Your answer:")} </span>
            {mixUp.placed}
          </span>{" "}
          <span className="sr-only">{t("Correct answer:")} </span>
          {mixUp.slot.label}
        </ExplainLine>
      ))}
    </ExplainLines>
  );
}
