import { Field, Headline } from "@/components/marketing/poster-field";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type ComponentProps, type ReactNode } from "react";
import { type CourseTone } from "./course-tone";
import { TwoToneName } from "./two-tone-name";

type LinkHref = ComponentProps<typeof Link>["href"];

/** One step of the way back in the line over a headline. */
export type Crumb = { href?: LinkHref; label: string };

/** Names land here in every length and language: the longer one is, or its longest word, the smaller it's set. */
const NAME_FITS = [
  { name: 24, step: "short", word: 11 },
  { name: 44, step: "medium", word: 14 },
  { name: 72, step: "long", word: 18 },
] as const;

/** The letters a sentence of ours adds around a name ("Get ready for the"). */
const SENTENCE_LENGTH = 24;

function getNameFit({ name, sentence }: { name: string; sentence: boolean }): string {
  const longestWord = Math.max(...name.split(/\s+/u).map((word) => word.length));
  const length = name.length + (sentence ? SENTENCE_LENGTH : 0);

  return NAME_FITS.find((fit) => length <= fit.name && longestWord <= fit.word)?.step ?? "longest";
}

/** The line over a headline: where the page sits ("Courses / Science"), the way back in it. */
function CatalogCrumbs({ crumbs, detail }: { crumbs: readonly Crumb[]; detail?: ReactNode }) {
  return (
    <p className="st-note st-crumbs">
      {crumbs.map((crumb) => (
        <span key={crumb.label}>
          {crumb.href ? (
            <Link className="st-crumb" href={crumb.href}>
              {crumb.label}
            </Link>
          ) : (
            crumb.label
          )}
        </span>
      ))}
      {detail && <span>{detail}</span>}
    </p>
  );
}

/**
 * The first screen of a course, a chapter or a lesson: where it sits, its name at poster size, its
 * line and its start (`children`), beside the course's art and a piece of it (`scene`).
 */
export function CatalogHero({
  children,
  crumbs,
  detail,
  id,
  lead,
  name,
  notice,
  scene,
  title,
  tone,
}: {
  children: ReactNode;
  crumbs: readonly Crumb[];
  detail?: ReactNode;
  id: string;
  lead?: string | null;
  /** The course's, chapter's or lesson's own name, which sets the headline's size. */
  name: string;
  /** Over everything, such as the course in the visitor's language. */
  notice?: ReactNode;
  scene: ReactNode;
  /** In place of the name alone, a sentence that holds it. */
  title?: ReactNode;
  tone: CourseTone;
}) {
  return (
    <Field aria-labelledby={id} first tone={tone}>
      <div className="st-wrap st-beside st-split">
        <div className="st-words">
          {notice}
          <CatalogCrumbs crumbs={crumbs} detail={detail} />
          <Headline
            as="h1"
            className="st-name"
            data-fit={getNameFit({ name, sentence: Boolean(title) })}
            id={id}
            size="hero"
          >
            {title || <TwoToneName name={name} />}
          </Headline>
          {lead && <p className="st-lead">{lead}</p>}
          {children}
        </div>
        {scene}
      </div>
    </Field>
  );
}
