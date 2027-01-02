import { Field, Headline, type Tone } from "@zoonk/ui/components/poster-field";
import { type ReactNode } from "react";

/** One idea on its own field: its words beside the scene that shows it. */
export function IdeaField({
  below,
  children,
  clip,
  flip = false,
  headline,
  lead,
  scene,
  tone,
}: {
  /** What else the idea has, under its words and its scene: a list to try. */
  below?: ReactNode;
  /** Something to press under the words: a link, or a tool's box. */
  children?: ReactNode;
  /** What lies on the field beyond the scene ends at the field's foot. */
  clip?: boolean;
  /** Puts the scene first on a laptop, never on a phone. */
  flip?: boolean;
  /** Two short lines, the second in `<em>`. */
  headline: ReactNode;
  lead: ReactNode;
  /** A `Scene`, 600 wide on a laptop. */
  scene: ReactNode;
  tone: Tone;
}) {
  return (
    <Field clip={clip} tone={tone}>
      <div className="st-wrap st-beside" data-flip={flip || undefined}>
        <div className="st-words">
          <Headline className="st-idea-title">{headline}</Headline>
          <p className="st-lead">{lead}</p>
          {children}
        </div>
        {scene}
      </div>
      {below}
    </Field>
  );
}
