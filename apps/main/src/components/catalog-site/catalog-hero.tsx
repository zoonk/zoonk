import { Link } from "@/i18n/navigation";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { type ComponentProps, type ReactNode } from "react";

type LinkHref = ComponentProps<typeof Link>["href"];

/** One step of the way back in the line over a headline; the last is where the visitor is. */
export type Crumb = { href?: LinkHref; label: string; subject?: boolean };

/** The line over a catalog headline: where the page sits ("Courses / Science"), the way back in it. */
function CatalogCrumbs({ crumbs, detail }: { crumbs: readonly Crumb[]; detail?: ReactNode }) {
  return (
    <div className="st-eyebrow st-crumbs st-trim">
      {crumbs.map((crumb) => (
        <div className="st-crumb-step" key={crumb.label}>
          {crumb.href ? (
            <Link className="st-crumb" href={crumb.href}>
              {crumb.subject ? <Eyebrow>{crumb.label}</Eyebrow> : crumb.label}
            </Link>
          ) : (
            crumb.label
          )}
        </div>
      ))}
      {detail && <span className="st-crumb-step">{detail}</span>}
    </div>
  );
}

/**
 * A catalog page's first screen: where it sits, its headline, one line under it, then the box and
 * the tree hanging from it (`children`). Centered on a laptop; on a phone every line starts at the
 * left margin, as a paragraph reads. `id` names the section by its headline.
 */
export function CatalogHero({
  children,
  crumbs,
  detail,
  id,
  large = false,
  lead,
  name = false,
  title,
}: {
  children: ReactNode;
  crumbs: readonly Crumb[];
  detail?: ReactNode;
  id: string;
  /** A short name (a course of up to a dozen letters) is drawn a size larger. */
  large?: boolean;
  lead?: string | null;
  /** The headline is a course's, chapter's or lesson's own name rather than a sentence of ours. */
  name?: boolean;
  title: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="st-hero st-chero st-wrap">
      <CatalogCrumbs crumbs={crumbs} detail={detail} />
      <h1
        className="st-display st-trim"
        data-large={large || undefined}
        data-name={name || undefined}
        id={id}
      >
        {title}
      </h1>
      {lead && <p className="st-lead st-chero-lead st-trim">{lead}</p>}
      {children}
    </section>
  );
}
