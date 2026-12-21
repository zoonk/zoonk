import { type Tone } from "@/lib/public/tones";
import { type ReactNode } from "react";
import { Field, Headline } from "../poster-field";

/** An idea with its words in the middle, over a `Scene` 1440 wide. */
export function CenterIdea({
  children,
  clip,
  headline,
  lead,
  tone,
}: {
  children: ReactNode;
  clip?: boolean;
  headline: ReactNode;
  lead?: string;
  tone: Tone;
}) {
  return (
    <Field clip={clip} tone={tone}>
      <div className="st-wrap st-center st-room-top st-center-idea" data-slot="poster-words">
        <Headline>{headline}</Headline>
        {lead && <p className="st-lead">{lead}</p>}
      </div>
      {children}
    </Field>
  );
}
