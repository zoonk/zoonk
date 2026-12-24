import { Field, Headline, type HeadlineSize, type Tone } from "@zoonk/ui/components/poster-field";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { type ReactNode } from "react";

/** A page's first screen with its words beside the product at work. */
export function SplitHero({
  children,
  clip,
  flip = false,
  lead,
  scene,
  size = "hero",
  title,
  tone,
}: {
  /** The page's action: the goal box, or its own start. */
  children: ReactNode;
  /** What lies on the field ends at its foot, for tall pieces. */
  clip?: boolean;
  /** Puts the scene first on a laptop, never on a phone. */
  flip?: boolean;
  lead?: ReactNode;
  scene: ReactNode;
  /** `section` for a title nobody chose for this size, such as a curriculum's. */
  size?: Extract<HeadlineSize, "giant" | "hero" | "section">;
  title: ReactNode;
  tone: Tone;
}) {
  return (
    <Field clip={clip} first tone={tone}>
      <div className="st-wrap st-beside st-split" data-flip={flip || undefined}>
        <div className="st-words">
          <Headline as="h1" size={size}>
            {title}
          </Headline>
          {lead && <p className="st-lead">{lead}</p>}
          {children}
        </div>
        {scene}
      </div>
    </Field>
  );
}

/**
 * A page's first screen with its words in the middle: `behind` lies around them and, on a phone,
 * under them, however many lines they take; `scene` lies under them on both.
 */
export function CenterHero({
  behind,
  children,
  clip,
  foot,
  height,
  id,
  lead,
  phone,
  scene,
  size = "wide",
  title,
  tone,
}: {
  behind?: ReactNode;
  children: ReactNode;
  /** What lies in the scene ends at the field's foot. */
  clip?: boolean;
  /** The room a laptop keeps under the words for what hangs over the first screen's foot. */
  foot?: number;
  /** The first screen's height in the design, where what lies `behind` needs the room. */
  height?: number;
  id?: string;
  lead?: ReactNode;
  /** The same on a phone, for words that stand alone. */
  phone?: number;
  scene?: ReactNode;
  size?: "hero" | "wide";
  title: ReactNode;
  tone: Tone;
}) {
  const style: CSSPropertiesWithVariables = {
    "--hero-foot": String(foot ?? 0),
    "--hero-h": String(height ?? 0),
    "--hero-phone": String(phone ?? 0),
  };

  return (
    <Field clip={clip} first tone={tone}>
      {behind && <div className="st-behind">{behind}</div>}
      <div className="st-wrap st-center st-center-hero" data-slot="poster-words" style={style}>
        <Headline as="h1" id={id} size={size}>
          {title}
        </Headline>
        {lead && <p className="st-lead">{lead}</p>}
        {children}
      </div>
      {scene}
    </Field>
  );
}
