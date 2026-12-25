import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { ActivityHintRow } from "../_components/activity-hint";
import { type ActivityCheckedProps } from "../activity-renderer";

/** What stays true however the corners move. */
export function GeometryBoardExplain({ content }: ActivityCheckedProps<"geometryBoard">) {
  return (
    <ActivityHintRow>
      <LessonRichText text={content.fields.invariant} />
    </ActivityHintRow>
  );
}
