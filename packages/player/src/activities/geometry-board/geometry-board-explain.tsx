import { ActivityTip } from "../_components/activity-tip";
import { type ActivityCheckedProps } from "../activity-renderer";

/** What stays true however the corners move. */
export function GeometryBoardExplain({ content }: ActivityCheckedProps<"geometryBoard">) {
  return <ActivityTip text={content.fields.invariant} />;
}
