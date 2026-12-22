import { Field, Headline } from "@/components/marketing/poster-field";
import { type ReactNode } from "react";
import { type CourseTone } from "./course-tone";

/** Short lines of the course's own, one per row, beside the characters who say them. */
export function PointsSection({
  flip,
  id,
  points,
  scene,
  title,
  tone,
}: {
  flip?: boolean;
  id: string;
  points: readonly string[];
  /** A `Scene`, 600 wide on a laptop. */
  scene: ReactNode;
  title: ReactNode;
  tone: CourseTone;
}) {
  return (
    <Field aria-labelledby={id} tone={tone}>
      <div className="st-wrap st-beside" data-flip={flip || undefined}>
        <div className="st-words">
          <Headline className="st-idea-title" id={id}>
            {title}
          </Headline>
          {points.length > 0 && (
            <ul className="st-points">
              {points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
        </div>
        {scene}
      </div>
    </Field>
  );
}
