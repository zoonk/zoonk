import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { ExplainLine, ExplainLines } from "../_components/activity-explain-lines";
import { type ActivityCheckedProps } from "../activity-renderer";
import { selectedCard } from "./selected-card";

export function SlotsExplain({ answer, content }: ActivityCheckedProps<"slots">) {
  const ids = answer?.kind === "selection" ? answer.ids : [];

  return (
    <ExplainLines>
      {content.fields.slots.map((slot) => {
        const card = selectedCard(slot, ids);

        return (
          card && (
            <ExplainLine key={card.id} note={<LessonRichText text={card.why} />}>
              <LessonRichText text={card.text} />
            </ExplainLine>
          )
        );
      })}
    </ExplainLines>
  );
}
