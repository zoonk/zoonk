import { PublicPageSkeleton } from "@/components/public/public-page";
import { WordsSkeleton } from "@/components/public/words-skeleton";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Field, Headline, type Tone } from "@zoonk/ui/components/poster-field";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type ComponentProps, type ReactNode } from "react";
import { type CourseTone } from "./course-tone";
import { TwoToneName } from "./two-tone-name";

type LinkHref = ComponentProps<typeof Link>["href"];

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

function HeroField({
  children,
  scene,
  ...field
}: Omit<ComponentProps<typeof Field>, "first"> & { scene: ReactNode }) {
  return (
    <Field first {...field}>
      <div className="st-wrap st-beside st-split">
        <div className="st-words">{children}</div>
        {scene}
      </div>
    </Field>
  );
}

/**
 * The first screen of a course, a chapter or a lesson while it's read: bars where most of them have
 * their words, in the page's own frame. Without a `tone` the page's color isn't known yet, and paper
 * turns into any of them best.
 */
export function CatalogPageSkeleton({
  crumbs,
  fit,
  scene,
  tone = "paper",
}: {
  /** The steps back, by their usual length. */
  crumbs: readonly string[];
  fit: "medium" | "short";
  scene: ReactNode;
  tone?: Tone;
}) {
  return (
    <PublicPageSkeleton pathname="/courses" tone={tone}>
      <HeroField aria-hidden="true" className="flex-1" scene={scene} tone={tone}>
        <p className="st-note st-crumbs">
          {crumbs.map((crumb) => (
            <span key={crumb}>
              <WordsSkeleton lines={[crumb]} />
            </span>
          ))}
        </p>
        <Headline as="p" className="st-name" data-fit={fit} size="hero">
          <WordsSkeleton lines={["w-[64%]", "w-[71%]"]} />
        </Headline>
        <p className="st-lead">
          <WordsSkeleton lines={["w-[88%]", "w-[92%]", "w-[46%]"]} phoneLines={["w-[85%]"]} />
        </p>
        <div className="st-cstart">
          <Skeleton className="h-15 w-48 rounded-2xl" />
        </div>
        <p className="st-note st-cstart-note">
          <WordsSkeleton lines={["w-64"]} />
        </p>
      </HeroField>
    </PublicPageSkeleton>
  );
}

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
    <HeroField aria-labelledby={id} scene={scene} tone={tone}>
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
    </HeroField>
  );
}
