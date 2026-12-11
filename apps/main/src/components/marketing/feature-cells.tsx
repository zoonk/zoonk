import { Link } from "@/i18n/navigation";
import { type getFeatureHref } from "@/lib/public/marketing-pages";
import { type ReactNode } from "react";

/** How many of the twelve columns a cell takes: a quarter (3), a third (4) or a half (6). */
export type CellSpan = "half" | "quarter" | "third";

/** A feature in its group: its name, its line and a real screen, the whole cell a link. */
export function Cell({
  children,
  href,
  name,
  span,
  what,
}: {
  children: ReactNode;
  href: ReturnType<typeof getFeatureHref>;
  name: string;
  span: CellSpan;
  what: string;
}) {
  return (
    <article className="st-cell" data-span={span}>
      <h3>
        <Link className="st-cell-name st-trim" href={href}>
          {name}
        </Link>
      </h3>
      <p className="st-cell-what st-trim">{what}</p>
      {children}
    </article>
  );
}

/** A heading over a row of cells: a tool page's "See also", a solution's "Also in your plan". */
export function CellsSection({
  children,
  id,
  title,
}: {
  children: ReactNode;
  id: string;
  title: string;
}) {
  return (
    <section aria-labelledby={id} className="st-sec st-also st-wrap">
      <h2 className="st-h2 st-trim" id={id}>
        {title}
      </h2>
      <div className="st-cells">{children}</div>
    </section>
  );
}

/** A group of the index: its big word, its one line, and its features. */
export function Group({
  children,
  id,
  line,
  word,
}: {
  children: ReactNode;
  id: string;
  line: string;
  word: string;
}) {
  return (
    <section aria-labelledby={`group-${id}`} className="st-group st-wrap">
      <div className="st-ghead">
        <h2 className="st-gword st-trim" id={`group-${id}`}>
          {word}
        </h2>
        <p className="st-gline st-trim">{line}</p>
      </div>
      <div className="st-cells">{children}</div>
    </section>
  );
}
