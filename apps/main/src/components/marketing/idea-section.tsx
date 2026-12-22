import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { ChevronRightIcon } from "lucide-react";
import { type ComponentProps, type ReactNode } from "react";

/** One idea of a feature or solution page: its words beside the scene that shows it, on its own field. */
export type Idea = Omit<ComponentProps<typeof IdeaField>, "children" | "flip"> & {
  /** Something to press in the link's place, such as a tool's box. */
  action?: ReactNode;
  id: string;
  /** The feature page the idea leads to. */
  link?: { name: string; slug: FeatureSlug };
};

/** An idea's words beside its scene; `flip` puts the scene first on a laptop, never on a phone. */
export function IdeaSection({
  flip,
  idea: { action, link, ...idea },
}: {
  flip: boolean;
  idea: Idea;
}) {
  return (
    <IdeaField {...idea} flip={flip}>
      {action ??
        (link && (
          <Link className="st-more st-idea-link" href={getFeatureHref(link.slug)}>
            {link.name}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        ))}
    </IdeaField>
  );
}
