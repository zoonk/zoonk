import { Link } from "@/i18n/navigation";
import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode } from "react";
import { SectionNumber } from "./site-pieces";

/** One idea of a feature or solution page: its words beside the scene that shows it. */
export type Idea = {
  headline: string;
  /** The idea's word beside its number, such as "Another way"; a tool page's ideas have none. */
  label?: string;
  lead: string;
  /** The feature page the idea leads to. */
  link?: { name: string; slug: FeatureSlug };
  scene: ReactNode;
};

/** An idea's text on five columns beside its scene, the two centered on each other. */
export function IdeaSection({ flip, idea, number }: { flip: boolean; idea: Idea; number: string }) {
  return (
    <section className="st-sec st-chapter st-idea st-wrap st-grid" data-flip={flip || undefined}>
      <div className="st-txt">
        {idea.label && <SectionNumber name={idea.label} number={number} />}
        <h2 className="st-h2 st-trim">{idea.headline}</h2>
        <p className="st-lead st-trim">{idea.lead}</p>
        {idea.link && (
          <Link className="st-more" href={getFeatureHref(idea.link.slug)}>
            {idea.link.name}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        )}
      </div>
      {idea.scene}
    </section>
  );
}
