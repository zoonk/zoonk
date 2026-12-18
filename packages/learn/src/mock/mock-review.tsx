"use client";

import {
  type MockReviewEntry,
  type MockSectionView,
} from "@zoonk/core/exams/mocks/mock-view-contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@zoonk/ui/components/tabs";
import { cn } from "@zoonk/ui/lib/utils";
import { UnsureMark, useMockSectionTitle, useUnsureLabel } from "./mock-labels";
import {
  type MockOutcome,
  OUTCOME_MARKS,
  OutcomeIcon,
  ReviewRows,
  useOutcomeWords,
} from "./mock-review-row";

/** A view of the answers: one outcome, or the ones the learner marked as unsure. */
export type MockReviewView = MockOutcome | "unsure";

type View = MockReviewView;

/** The meter's order: what went right first, then what didn't. */
const OUTCOMES: readonly MockOutcome[] = ["right", "wrong", "partial", "blank"];

/** The view that opens first: what needs looking at most. */
const FIRST_VIEWS: readonly View[] = ["wrong", "blank", "partial", "unsure", "right"];

/** Inside the unsure view: the misses first. */
const UNSURE_ORDER: readonly MockOutcome[] = ["wrong", "blank", "partial", "right"];

type Sectioned = (entry: MockReviewEntry) => MockSectionView | undefined;

function inView(view: View) {
  return (entry: MockReviewEntry) => (view === "unsure" ? entry.unsure : entry.outcome === view);
}

function ViewMark({ view }: { view: View }) {
  return view === "unsure" ? (
    <UnsureMark className="text-warning-text size-4" />
  ) : (
    <OutcomeIcon outcome={view} />
  );
}

/** A group's header: its mark and how many it holds, or its section's name. */
function GroupHeader({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-muted-foreground flex items-center gap-1.5 pt-4 text-xs font-medium">
      {children}
    </h3>
  );
}

/** The ones the learner wasn't sure of, by how they went: the misses first. */
function UnsureRows({
  entries,
  labels,
  sectionOf,
}: {
  entries: readonly MockReviewEntry[];
  labels: TrueFalseLabels;
  sectionOf: Sectioned;
}) {
  const words = useOutcomeWords();

  const groups = UNSURE_ORDER.map((outcome) => ({
    entries: entries.filter(inView(outcome)),
    outcome,
  })).filter((group) => group.entries.length > 0);

  return groups.map((group) => (
    <section className="flex flex-col gap-1 first:[&>h3]:pt-0" key={group.outcome}>
      <GroupHeader>
        <OutcomeIcon className="size-3.5" outcome={group.outcome} />
        <span className="sr-only">{words[group.outcome]}</span>
        <span className="font-mono tabular-nums">{group.entries.length}</span>
      </GroupHeader>
      <ReviewRows
        entries={group.entries}
        labels={labels}
        sectionOf={sectionOf}
        showsUnsure={false}
      />
    </section>
  ));
}

/** A paper of several sections numbers each from 1, so its rows group under their section. */
function SectionRows({
  entries,
  labels,
  sections,
  sectionOf,
}: {
  entries: readonly MockReviewEntry[];
  labels: TrueFalseLabels;
  sections: readonly MockSectionView[] | null;
  sectionOf: Sectioned;
}) {
  const title = useMockSectionTitle();

  if (!sections) {
    return <ReviewRows entries={entries} labels={labels} sectionOf={sectionOf} showsUnsure />;
  }

  return [...Map.groupBy(entries, (entry) => entry.section)].map(([index, rows]) => {
    const section = sections[index];

    return (
      <section className="flex flex-col gap-1 first:[&>h3]:pt-0" key={index}>
        {section && <GroupHeader>{title(section)}</GroupHeader>}
        <ReviewRows entries={rows} labels={labels} sectionOf={sectionOf} showsUnsure />
      </section>
    );
  });
}

function AnswerMeter({ counts }: { counts: Record<MockOutcome, number> }) {
  return (
    <MeterParts>
      {OUTCOMES.filter((outcome) => counts[outcome] > 0).map((outcome) => (
        <MeterPart className={OUTCOME_MARKS[outcome].part} key={outcome} weight={counts[outcome]} />
      ))}
    </MeterParts>
  );
}

function countViews(review: readonly MockReviewEntry[]) {
  const count = (view: View) => review.filter(inView(view)).length;

  const counts: Record<MockOutcome, number> = {
    blank: count("blank"),
    partial: count("partial"),
    right: count("right"),
    wrong: count("wrong"),
  };

  const unsure = count("unsure");

  const views: View[] = [
    ...OUTCOMES.filter((outcome) => counts[outcome] > 0),
    ...(unsure > 0 ? (["unsure"] as const) : []),
  ];

  return { counts, unsure, views };
}

/**
 * Every question the learner sat, under the meter of how they went. Each part of the meter is a
 * tab with its count, and the bookmark the learner set during the exam is one more, apart from
 * them, since an unsure answer also went right or wrong. A row shows the question and the right
 * answer, and opens in place to the passage, both answers and why.
 */
export function MockReview({
  opensOn,
  review,
  sections,
  trueFalseLabels,
}: {
  /** Where a public page's example opens, to show the view its words are about. */
  opensOn?: MockReviewView;
  review: readonly MockReviewEntry[];
  sections: readonly MockSectionView[];
  trueFalseLabels: TrueFalseLabels;
}) {
  const words = useOutcomeWords();
  const unsureLabel = useUnsureLabel();

  if (review.length === 0) {
    return null;
  }

  const { counts, unsure, views } = countViews(review);

  const first =
    (opensOn && views.includes(opensOn) ? opensOn : null) ??
    FIRST_VIEWS.find((view) => views.includes(view)) ??
    "right";

  const several = sections.filter((section) => section.questions > 0).length > 1;
  const sectionOf: Sectioned = (entry) => (several ? sections[entry.section] : undefined);

  return (
    <Tabs className="w-full gap-4" data-slot="mock-review" defaultValue={first}>
      <AnswerMeter counts={counts} />

      <TabsList className="flex-wrap">
        {views.map((view) => (
          <TabsTrigger
            className={cn(view === "unsure" && views.length > 1 && "ms-auto")}
            key={view}
            value={view}
          >
            <ViewMark view={view} />
            <span className="sr-only">{view === "unsure" ? unsureLabel : words[view]}</span>
            <span className="font-mono tabular-nums">
              {view === "unsure" ? unsure : counts[view]}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>

      {views.map((view) => (
        <TabsContent className="flex flex-col" keepMounted key={view} value={view}>
          {view === "unsure" ? (
            <UnsureRows
              entries={review.filter(inView(view))}
              labels={trueFalseLabels}
              sectionOf={sectionOf}
            />
          ) : (
            <SectionRows
              entries={review.filter(inView(view))}
              labels={trueFalseLabels}
              sectionOf={sectionOf}
              sections={several ? sections : null}
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
