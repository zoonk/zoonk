import { LETTER_SCALE } from "@zoonk/ui/lib/letter-scale";
import "./story-stage.css";

/**
 * A moment of studying, drawn twice: what a learner knows from elsewhere in the middle, and ours as the
 * card their press brings in. The words beside it say the same, so it has no name of its own.
 */
export function StoryStage({
  becomes = false,
  card,
  children,
}: {
  /** What was there turns into the card. Otherwise it stays in sight behind it, to compare. */
  becomes?: boolean;
  card?: React.ReactNode;
  children: React.ReactNode;
}) {
  const place = becomes ? "gone" : "behind";

  return (
    <div
      aria-hidden="true"
      className="story-stage bg-muted dark:bg-card relative grid w-full place-items-center overflow-hidden rounded-2xl text-start"
      data-slot="story-stage"
      style={LETTER_SCALE}
    >
      <div className="story-usual" data-place={card ? place : undefined}>
        {children}
      </div>

      {card && (
        <div
          className="story-ours bg-card text-card-foreground animate-settle flex flex-col justify-center overflow-hidden rounded-2xl shadow-lg"
          data-becomes={becomes || undefined}
        >
          {card}
        </div>
      )}
    </div>
  );
}
