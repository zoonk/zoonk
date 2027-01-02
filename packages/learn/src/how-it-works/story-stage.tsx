import { LETTER_SCALE } from "@zoonk/ui/lib/letter-scale";
import "./story-stage.css";

/**
 * What a plan comes with, drawn as a card, over the usual way to do the same where there's one to
 * compare it with. The words under it say the same, so it has no name of its own.
 */
export function StoryStage({
  arrives,
  children,
  low = false,
  usual,
}: {
  /** The learner's press brought it, so the card lands. Otherwise all of it is there already. */
  arrives: boolean;
  children: React.ReactNode;
  /** More of the usual way shows over the card. */
  low?: boolean;
  usual?: React.ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="story-stage bg-muted dark:bg-card relative grid w-full place-items-center overflow-hidden rounded-2xl text-start"
      data-slot="story-stage"
      data-still={!arrives || undefined}
      style={LETTER_SCALE}
    >
      {usual && <div className="story-usual">{usual}</div>}

      <div
        className="story-ours bg-card text-card-foreground animate-settle flex flex-col justify-center overflow-hidden rounded-2xl shadow-lg"
        data-alone={!usual || undefined}
        data-low={low || undefined}
      >
        {children}
      </div>
    </div>
  );
}
