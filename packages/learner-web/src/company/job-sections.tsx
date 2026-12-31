"use client";

import {
  type BrandOpeningLine,
  type BrandOpeningSection,
} from "@zoonk/core/brands/openings/contract";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";

type Kind = BrandOpeningSection["kind"];

function useTitles(): Record<Kind, string> {
  const t = useExtracted();

  return {
    about: t("About the job"),
    asks: t({
      description: "Over the main things a company's job asks someone to do or know.",
      message: "They ask for",
    }),
    company: t({
      description: "Over what a company says of itself, at the end of its job.",
      message: "About the company",
    }),
    does: t("What you’ll do"),
    offers: t({
      description: "Over what a company gives whoever takes its job: pay, vacation and so on.",
      message: "What you get",
    }),
    plus: t({
      description: "Over what helps to get a job and isn't required.",
      message: "Nice to have",
    }),
    steps: t({
      description: "Over the steps a company takes to hire someone, in order.",
      message: "How hiring works",
    }),
  };
}

function Lines({
  isOrdered = false,
  lines,
}: {
  isOrdered?: boolean;
  lines: readonly BrandOpeningLine[];
}) {
  const List = isOrdered ? "ol" : "ul";

  return (
    <List className="flex flex-col gap-2">
      {lines.map(({ id, text }, index) => (
        <li className="flex gap-3 text-base leading-6" key={id}>
          <span aria-hidden="true" className="flex h-6 w-4 shrink-0 items-center justify-center">
            {isOrdered ? (
              <span className="text-muted-foreground font-mono text-sm tabular-nums">
                {index + 1}
              </span>
            ) : (
              <span className="bg-foreground/25 size-1.5 rounded-full" />
            )}
          </span>
          <span className="min-w-0 text-pretty wrap-anywhere">{text}</span>
        </li>
      ))}
    </List>
  );
}

/** Each run of lines that was a list stays one, between the paragraphs around it. */
function groupRuns(lines: readonly BrandOpeningLine[]): BrandOpeningLine[][] {
  const starts = lines.flatMap((line, index) =>
    line.isListItem && lines[index - 1]?.isListItem ? [] : [index],
  );

  return starts.map((start, index) => lines.slice(start, starts[index + 1]));
}

function Paragraphs({ lines }: { lines: readonly BrandOpeningLine[] }) {
  return groupRuns(lines).map((run) => {
    const [first] = run;

    return first?.isListItem ? (
      <Lines key={first.id} lines={run} />
    ) : (
      <p className="max-w-column text-base leading-7 text-pretty wrap-anywhere" key={first?.id}>
        {first?.text}
      </p>
    );
  });
}

function LearnedHere() {
  const t = useExtracted();

  return t({
    description: "Beside a check: marks what a job asks for that the person learned on Zoonk.",
    message: "Learned here",
  });
}

/** The check arrives after the page, in the place of the dot every other list has. */
function KnownMark({ isKnown }: { isKnown: boolean }) {
  return (
    <ListRowLeading className="w-4">
      {isKnown ? (
        <>
          <DoneMark />
          <span className="sr-only">
            <LearnedHere />
          </span>
        </>
      ) : (
        <span aria-hidden="true" className="bg-foreground/25 size-1.5 rounded-full" />
      )}
    </ListRowLeading>
  );
}

/** Each requirement with what's the reader's own at its ends: a check, or the lessons that teach it. */
function Requirements({
  known,
  lines,
}: {
  known: ReadonlySet<string>;
  lines: readonly BrandOpeningLine[];
}) {
  const t = useExtracted();

  return (
    <ListGroup as="ul" className="-mt-1 -mb-3">
      {lines.map(({ id, lessons, text }) => {
        const isKnown = known.has(id);

        return (
          <li key={id}>
            <ListRow className="items-center">
              <KnownMark isKnown={isKnown} />
              <ListRowContent className="py-3">
                <ListRowTitle className="text-base leading-6 font-normal text-pretty wrap-anywhere">
                  {text}
                </ListRowTitle>
              </ListRowContent>
              {!isKnown && lessons > 0 && (
                <ListRowTrailing className="shrink-0">
                  {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
                </ListRowTrailing>
              )}
            </ListRow>
          </li>
        );
      })}
    </ListGroup>
  );
}

function Section({
  known,
  section: { kind, lines },
}: {
  known: ReadonlySet<string>;
  section: BrandOpeningSection;
}) {
  switch (kind) {
    case "about":
    case "company":
      return <Paragraphs lines={lines} />;
    case "asks":
    case "plus":
      return <Requirements known={known} lines={lines} />;
    case "does":
    case "offers":
      return <Lines lines={lines} />;
    case "steps":
      return <Lines isOrdered lines={lines} />;
    default:
      return kind satisfies never;
  }
}

/** What a posting says, always in one order. `known` is the reader's alone. */
export function JobSections({
  known,
  language,
  sections,
}: {
  known: ReadonlySet<string>;
  /** The one the lines are in, for a page in another language. */
  language: string | null;
  sections: readonly BrandOpeningSection[];
}) {
  const titles = useTitles();
  const marked = sections.find(({ lines }) => lines.some(({ id }) => known.has(id)))?.kind;

  return (
    <div className="max-w-form flex flex-col gap-10 lg:gap-12">
      {sections.map((section) => (
        <section className="flex flex-col gap-3" key={section.kind}>
          <div className="flex min-h-6.5 items-center justify-between gap-4">
            <h2 className="text-section">{titles[section.kind]}</h2>
            {section.kind === marked && (
              <span
                aria-hidden="true"
                className="text-muted-foreground text-compact flex shrink-0 items-center gap-1.5"
              >
                <DoneMark />
                <LearnedHere />
              </span>
            )}
          </div>
          <div className="contents" lang={language ?? undefined}>
            <Section known={known} section={section} />
          </div>
        </section>
      ))}
    </div>
  );
}
