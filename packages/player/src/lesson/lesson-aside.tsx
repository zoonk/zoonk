"use client";

import { Disclosure } from "@zoonk/learn/_components/disclosure";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { NumberedLine } from "@zoonk/learn/_components/numbered-line";
import {
  TaskAside,
  TaskAsideContent,
  TaskAsideSection,
} from "@zoonk/learn/_components/task-layout";
import { GrammarTipSteps } from "@zoonk/learn/language/grammar-tip/grammar-tip-steps";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichInlineSegments } from "@zoonk/learn/rich-text/rich-inline-segments";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";
import { SpokenMath } from "@zoonk/learn/rich-text/spoken-math";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, CircleHelpIcon, TextQuoteIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayerContentFrame } from "../components/step-layouts";
import { TutorConversationLink, TutorDock } from "../questions/tutor-dock";
import { LessonMap } from "./_components/lesson-map";
import { getLessonOutline, getLessonRecap, getRecapMark } from "./_utils/lesson-aside";
import {
  type ExplainingStep,
  getExplanationsAfter,
  isLanguageStep,
  isReadStep,
} from "./_utils/lesson-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "./lesson-player-context";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { useShowsMiss } from "./tutor/use-shows-miss";

const RECAP_TEXT_CLASS = "text-foreground text-sm leading-relaxed";

function WorkedExampleRecap({
  mark,
  step,
}: {
  mark: string | null;
  step: Extract<ExplainingStep, { kind: "workedExample" }>;
}) {
  const t = useExtracted();
  const { content } = step;
  const hasCodeResult = parseRichBlocks(content.result).some((block) => block.kind === "code");

  return (
    <>
      <RichTextBlocks className={RECAP_TEXT_CLASS} mark={mark} text={content.problem} />

      <ol aria-label={t("Steps")} className="flex flex-col gap-2">
        {content.steps.map((line, index) => {
          const key = `step-${index}`;

          return (
            <NumberedLine className={RECAP_TEXT_CLASS} key={key} number={index + 1} size="row">
              <RichTextBlocks mark={mark} text={line.text} />
              {line.math && (
                <RichInlineSegments segments={[{ kind: "displayMath", text: line.math }]} />
              )}
            </NumberedLine>
          );
        })}
      </ol>

      {hasCodeResult ? (
        <div className={cn(RECAP_TEXT_CLASS, "flex flex-col gap-1")}>
          <p className="text-muted-foreground font-medium">{t("Result")}</p>
          <RichTextBlocks mark={mark} text={content.result} />
        </div>
      ) : (
        <p className={RECAP_TEXT_CLASS}>
          <span className="text-muted-foreground font-medium">{t("Result")}</span>{" "}
          <LessonRichText mark={mark} text={content.result} />
        </p>
      )}
    </>
  );
}

function RecapText({ mark, step }: { mark: string | null; step: ExplainingStep }) {
  if (step.kind === "workedExample") {
    return <WorkedExampleRecap mark={mark} step={step} />;
  }

  if (step.content.tip) {
    return <GrammarTipSteps size="row" tip={step.content.tip} />;
  }

  return <RichTextBlocks className={RECAP_TEXT_CLASS} mark={mark} text={step.content.text} />;
}

function RecapBody({
  mark,
  step,
  titled = true,
}: {
  mark: string | null;
  step: ExplainingStep;
  titled?: boolean;
}) {
  const title = titled && step.content.title;

  return (
    <>
      {title && (
        <h3 className="text-sm leading-snug font-semibold">
          <SpokenMath>
            <LessonRichText text={title} />
          </SpokenMath>
        </h3>
      )}

      <RecapText mark={mark} step={step} />

      <LessonVisual visual={step.content.visual} />
    </>
  );
}

function LessonRecap({
  folded,
  mark,
  step,
}: {
  folded: boolean;
  mark: string | null;
  step: ExplainingStep;
}) {
  return (
    <TaskAsideContent
      className={cn("without-aside:hidden flex flex-col gap-3", folded && "question-spread:hidden")}
      data-slot="lesson-recap"
    >
      <RecapBody mark={mark} step={step} />
    </TaskAsideContent>
  );
}

function useScreenRecap() {
  const t = useExtracted();

  const recapTitle = t({
    description: "Heading of the panel that recaps the lesson, not a button.",
    message: "From the lesson",
  });

  const { screen, state } = useLessonPlayer();
  const recap = getLessonRecap(state);
  const showsMiss = useShowsMiss();
  const mark = showsMiss && screen.step ? getRecapMark({ recap, step: screen.step }) : null;

  const folded = state.phase !== "feedback" && getExplanationsAfter(state).length === 0;
  return { folded, mark, recap, recapTitle };
}

export function useHasRecap(): boolean {
  return useScreenRecap().recap !== null;
}

/** The lesson's own screen behind a checked answer, where Explain shows it. */
export function LessonRecapSection() {
  const { mark, recap, recapTitle } = useScreenRecap();

  if (!recap) {
    return null;
  }

  return (
    <TaskAsideSection title={recapTitle}>
      <div className="flex flex-col gap-3" data-slot="lesson-explain-recap">
        <RecapBody mark={mark} step={recap.step} />
      </div>
    </TaskAsideSection>
  );
}

/** Folded under a question on a phone until it's checked; then Explain holds it. */
export function LessonRecapRow() {
  const { folded, mark, recap, recapTitle } = useScreenRecap();

  if (!recap || !folded) {
    return null;
  }

  const { title } = recap.step.content;

  return (
    <PlayerContentFrame
      className="without-aside:block question-spread:block order-last hidden px-0"
      data-slot="lesson-recap-row"
    >
      <Disclosure
        description={title ? <LessonRichText text={title} /> : undefined}
        icon={
          <ListRowIcon>
            <TextQuoteIcon />
          </ListRowIcon>
        }
        title={recapTitle}
      >
        <div className="flex flex-col gap-3">
          <RecapBody mark={mark} step={recap.step} titled={false} />
        </div>
      </Disclosure>
    </PlayerContentFrame>
  );
}

function LessonOutline() {
  const t = useExtracted();
  const { state } = useLessonPlayer();
  const { questions, rows } = getLessonOutline(state);

  return (
    <ListGroup aria-label={t("Outline")} role="list">
      {rows.map((row) => (
        <ListRow
          aria-current={row.state === "current" ? "step" : undefined}
          key={row.id}
          role="listitem"
        >
          <ListRowLeading>
            <span className="text-faint w-4 font-mono text-xs tabular-nums">{row.number}</span>
          </ListRowLeading>
          <ListRowBody>
            <ListRowContent>
              <ListRowTitle className={cn(row.state === "read" && "text-muted-foreground")}>
                <LessonRichText text={row.title} />
                {row.state === "read" && <span className="sr-only">{t(", read")}</span>}
              </ListRowTitle>
            </ListRowContent>
            {row.state === "read" && (
              <ListRowTrailing>
                <CheckIcon aria-hidden="true" className="text-faint size-3.5" />
              </ListRowTrailing>
            )}
          </ListRowBody>
        </ListRow>
      ))}

      {questions > 0 && (
        <ListRow role="listitem">
          <ListRowLeading>
            <CircleHelpIcon aria-hidden="true" className="text-muted-foreground size-4" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle className="text-muted-foreground">
              {t(
                "{count, plural, one {# quick question at the end} other {# quick questions at the end}}",
                { count: questions },
              )}
            </ListRowTitle>
          </ListRowContent>
        </ListRow>
      )}
    </ListGroup>
  );
}

function useShowsOutline(step: PlayableLibraryStep): boolean {
  const { outline } = useLessonPlayerConfig();
  return outline && !isLanguageStep(step) && isReadStep(step);
}

function ScreenAside({ step }: { step: PlayableLibraryStep }) {
  const t = useExtracted();
  const { folded, mark, recap, recapTitle } = useScreenRecap();
  const showsOutline = useShowsOutline(step);

  return (
    <TaskAside
      label={t("Help with this screen")}
      meta={<TutorConversationLink />}
      title={
        (recap && (
          <span className={folded ? "question-spread:hidden" : undefined}>{recapTitle}</span>
        )) ||
        (showsOutline && t("Outline")) ||
        undefined
      }
    >
      {recap && <LessonRecap folded={folded} mark={mark} step={recap.step} />}
      {showsOutline && (
        <TaskAsideContent className="with-aside:group-data-aside/task:pt-0">
          <LessonOutline />
        </TaskAsideContent>
      )}
      <TutorDock />
    </TaskAside>
  );
}

export function BuddyAside() {
  const t = useExtracted();

  return (
    <TaskAside label={t("Help with this screen")}>
      <TutorDock />
    </TaskAside>
  );
}

export function LessonAside() {
  const t = useExtracted();
  const { lesson } = useLessonPlayerConfig();
  const { screen, state } = useLessonPlayer();

  if (state.phase === "completed" && lesson.summary) {
    return (
      <TaskAside label={t("Lesson map")} title={t("Lesson map")}>
        <LessonMap drawing={lesson.drawing} map={lesson.summary} title={lesson.title} />
      </TaskAside>
    );
  }

  if (state.phase === "map" || state.phase === "completed") {
    return <BuddyAside />;
  }

  if (!screen.step) {
    return <TaskAside label={t("Help with this screen")} />;
  }

  return <ScreenAside step={screen.step} />;
}
