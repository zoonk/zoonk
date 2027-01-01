"use client";

import { type WeekSummary } from "@zoonk/core/milestones/contract";
import { getTrophy } from "@zoonk/core/milestones/milestone-rules";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { ChallengeMedal } from "@zoonk/ui/components/challenge-medal";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { ArrowUpIcon, TrendingUpIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { KindMark } from "../_components/kind-tile";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { ListLoadError } from "../_components/list-load-error";
import { StatusMark } from "../_components/status-mark";
import { useQuestionCount } from "../_components/stop-copy";
import { useFormatShare } from "../_utils/percent";
import { useFormatDuration } from "../_utils/time-format";
import { useChallengeWinsLabel } from "../collection/use-challenge-wins-label";
import { usePathStageName } from "../stages/stage-name";
import { type WeeklyRecapState } from "./use-weekly-recap";

const SKELETON_ROWS = 3;

/** How much more than the week before, in progress blue under one readout: time, or questions when only they grew. */
export function WeekGain({ of, state }: { of: "minutes" | "questions"; state: WeeklyRecapState }) {
  const t = useExtracted();
  const formatDuration = useFormatDuration();

  if (!state.recap) {
    return null;
  }

  const { minutes, questions } = state.recap.comparison;
  const grew = of === "minutes" ? minutes > 0 : minutes <= 0 && questions > 0;

  if (!grew) {
    return null;
  }

  return (
    <span className="text-success-text flex items-center gap-1 font-mono text-xs font-medium tabular-nums">
      <ArrowUpIcon aria-hidden="true" className="size-3.5" />
      {of === "minutes"
        ? t({
            description:
              "[study-duration] Under the week's study time: how much more than the week before, after an up arrow, such as “4 hr 1 min more”.",
            message: "{time} more",
            values: { time: formatDuration(minutes) },
          })
        : t({
            description:
              "[question-count] Under the week's questions: how many more than the week before, after an up arrow, such as “12 more”.",
            message: "{count, number} more",
            values: { count: questions },
          })}
    </span>
  );
}

/** The week's questions, or that they and the list under the days didn't load, with the way to retry. */
export function WeekQuestions({
  onRetry,
  state,
}: {
  onRetry: () => void;
  state: WeeklyRecapState;
}) {
  const questionCount = useQuestionCount();

  if (state.recap) {
    return <BigQuantity>{questionCount(state.recap.week.questions)}</BigQuantity>;
  }

  if (state.status === "failed") {
    return <ListLoadError onRetry={onRetry} />;
  }

  return (
    <Skeleton as="span" className="text-readout w-32">
      {"\u00A0"}
    </Skeleton>
  );
}

/** Rows beside one that opens a page keep its chevron's room, so their values end with its. */
function AddedRow({
  chevronSpace,
  label,
  mark,
  name,
  value,
}: {
  chevronSpace: boolean;
  label: string;
  mark: React.ReactNode;
  /** What the mark says, for a screen reader. */
  name?: string;
  value?: string;
}) {
  return (
    <ListRow>
      <ListRowLeading>{mark}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>
            {name && <span className="sr-only">{`${name}: `}</span>}
            {label}
          </ListRowTitle>
        </ListRowContent>
        {value && <ListRowTrailing>{value}</ListRowTrailing>}
      </ListRowBody>
      {chevronSpace && <ListRowChevronSpace />}
    </ListRow>
  );
}

/** The week's wins beside the trophy's medal, opening the collection. */
function ChallengeWinsRow({
  collectionHref,
  total,
  week,
}: {
  collectionHref: string;
  total: number;
  week: number;
}) {
  const format = useFormatter();
  const label = useChallengeWinsLabel();
  const trophy = getTrophy(total);

  return (
    trophy && (
      <ListRowLink href={collectionHref}>
        <ListRowLeading>
          {/* Wider than the other rows' 16px marks so its rim shows the tier; it keeps their slot. */}
          <ChallengeMedal className="-mx-0.5 size-5 shrink-0" tier={trophy.tier} />
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle>{label}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{format.number(week)}</ListRowTrailing>
        </ListRowBody>
      </ListRowLink>
    )
  );
}

/** A row with nothing to say isn't drawn, so a light week is a short list. */
function AddedRows({ collectionHref, recap }: { collectionHref: string; recap: WeekSummary }) {
  const t = useExtracted();
  const format = useFormatter();
  const formatShare = useFormatShare();
  const stageName = usePathStageName();
  const { badges, buddyAte, challengeWins, stagesCompleted, turnaround } = recap;
  const wins = badges.length;
  const chevronSpace = wins > 0;

  const counts = [
    { count: buddyAte.newIdeas, kind: "lesson", label: t("New topics") },
    { count: buddyAte.reviews, kind: "review", label: t("Reviews done") },
    { count: buddyAte.fixes, kind: "mistakes", label: t("Mistakes fixed") },
  ] as const;

  return (
    <ListGroup className="empty:hidden">
      {stagesCompleted.map((stage) => (
        <AddedRow
          chevronSpace={chevronSpace}
          key={stage}
          label={stageName(stage)}
          mark={
            <StatusMark
              label={t({
                description:
                  "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
                id: "studyItemDone",
                message: "Done",
              })}
              status="done"
            />
          }
        />
      ))}
      {counts.map(
        ({ count, kind, label }) =>
          count > 0 && (
            <AddedRow
              chevronSpace={chevronSpace}
              key={kind}
              label={label}
              mark={<KindMark kind={kind} />}
              value={format.number(count)}
            />
          ),
      )}
      {wins > 0 && (
        <ChallengeWinsRow collectionHref={collectionHref} total={challengeWins} week={wins} />
      )}
      {turnaround && (
        <AddedRow
          chevronSpace={chevronSpace}
          label={t({
            description:
              'A topic and how its share of right answers grew in a week: "Fractions · 40% to 85%".',
            message: "{topic} · {from} to {to}",
            values: {
              from: formatShare(turnaround.from),
              to: formatShare(turnaround.to),
              topic: turnaround.name,
            },
          })}
          mark={
            <ListRowIcon>
              <TrendingUpIcon />
            </ListRowIcon>
          }
          name={t("Most improved")}
        />
      )}
    </ListGroup>
  );
}

/** What the week added: stages, topics, reviews, fixes, wins and the topic that grew the most. */
export function WeekAdded({
  collectionHref,
  state,
}: {
  collectionHref: string;
  state: WeeklyRecapState;
}) {
  if (state.recap) {
    return <AddedRows collectionHref={collectionHref} recap={state.recap} />;
  }

  if (state.status === "failed") {
    return null;
  }

  return (
    <div aria-hidden="true" className="flex flex-col">
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <span className="min-h-control flex items-center" key={index}>
          <Skeleton as="span" className="h-4 w-40" />
        </span>
      ))}
    </div>
  );
}
