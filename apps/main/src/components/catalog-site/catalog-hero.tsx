import { Link } from "@/i18n/navigation";
import { type ComponentProps, type ReactNode } from "react";

type LinkHref = ComponentProps<typeof Link>["href"];

/** One step of the way back in the line over a headline; the last is where the visitor is. */
export type Crumb = { href?: LinkHref; label: string };

/** The line over a catalog headline: where the page sits ("Courses / Science"), the way back in it. */
function CatalogCrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <p className="st-eyebrow st-crumbs st-trim">
      {crumbs.map((crumb) => (
        <span className="st-crumb-step" key={crumb.label}>
          {crumb.href ? (
            <Link className="st-crumb" href={crumb.href}>
              {crumb.label}
            </Link>
          ) : (
            crumb.label
          )}
        </span>
      ))}
    </p>
  );
}

/**
 * A catalog page's first screen: where it sits, its headline, one line under it, then the box and
 * the tree hanging from it (`children`). `id` names the section by its headline.
 */
export function CatalogHero({
  children,
  crumbs,
  id,
  large = false,
  lead,
  left = false,
  name = false,
  title,
}: {
  children: ReactNode;
  crumbs: readonly Crumb[];
  id: string;
  /** A short name (a course of up to a dozen letters) is drawn a size larger. */
  large?: boolean;
  lead?: string | null;
  /** On a phone its lines start at the left margin and take the column's whole width, as a page about one course reads. */
  left?: boolean;
  /** The headline is a course's, chapter's or lesson's own name rather than a sentence of ours. */
  name?: boolean;
  title: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="st-hero st-chero st-wrap"
      data-left={left || undefined}
    >
      <CatalogCrumbs crumbs={crumbs} />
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
