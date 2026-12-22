import { ActivityCanvas } from "../_components/activity-canvas";
import { type ActivityRendererProps } from "../activity-renderer";

export function PlayActivity({ labelId, score }: ActivityRendererProps<"play">) {
  return (
    <ActivityCanvas labelId={labelId}>
      <ul>
        {score?.parts.map((part) => (
          <li key={part.key}>{part.title ?? part.key}</li>
        ))}
      </ul>
    </ActivityCanvas>
  );
}
