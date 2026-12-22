import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { type Tone } from "@/lib/public/tones";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode } from "react";
import { Field, Headline } from "./poster-field";

/** One idea of a feature or solution page: its words beside the scene that shows it, on its own field. */
export type Idea = {
  /** Something to press in the link's place, such as a tool's box. */
  action?: ReactNode;
  /** What lies on the field beyond the scene ends at the field's foot. */
  clip?: boolean;
  /** Two short lines, the second in `<em>`. */
  headline: ReactNode;
  id: string;
  lead: string;
  /** The feature page the idea leads to. */
  link?: { name: string; slug: FeatureSlug };
  /** A `Scene`, 600 wide on a laptop. */
  scene: ReactNode;
  tone: Tone;
};

/** An idea's words beside its scene; `flip` puts the scene first on a laptop, never on a phone. */
export function IdeaSection({ flip, idea }: { flip: boolean; idea: Idea }) {
  return (
    <Field clip={idea.clip} tone={idea.tone}>
      <div className="st-wrap st-beside" data-flip={flip || undefined}>
        <div className="st-words">
          <Headline className="st-idea-title">{idea.headline}</Headline>
          <p className="st-lead">{idea.lead}</p>
          {idea.action}
          {idea.link && !idea.action && (
            <Link className="st-more st-idea-link" href={getFeatureHref(idea.link.slug)}>
              {idea.link.name}
              <ChevronRightIcon aria-hidden="true" />
            </Link>
          )}
        </div>
        {idea.scene}
      </div>
    </Field>
  );
}
