import { getFeatureHref } from "@/lib/public/marketing-pages";
import { type Tone } from "@/lib/public/tones";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { ChevronRightIcon } from "lucide-react";
import { type ReactNode } from "react";
import { type Idea } from "../idea-section";
import { Field, Headline } from "../poster-field";

/** An idea with its words in the middle, over a `Scene` 1440 wide. */
export function CenterIdea({
  children,
  clip,
  headline,
  lead,
  link,
  tone,
}: {
  children: ReactNode;
  clip?: boolean;
  headline: ReactNode;
  lead?: string;
  link?: Idea["link"];
  tone: Tone;
}) {
  return (
    <Field clip={clip} tone={tone}>
      <div className="st-wrap st-center st-room-top st-center-idea" data-slot="poster-words">
        <Headline>{headline}</Headline>
        {lead && <p className="st-lead">{lead}</p>}
        {link && (
          <Link className="st-more st-idea-link" href={getFeatureHref(link.slug)}>
            {link.name}
            <ChevronRightIcon aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </Field>
  );
}
