"use client";

import { Disclosure } from "@zoonk/learn/_components/disclosure";
import { ListRowIcon } from "@zoonk/learn/_components/list-group";
import { NumberedLine } from "@zoonk/learn/_components/numbered-line";
import { TaskAsideContent, TaskAsideSection } from "@zoonk/learn/_components/task-layout";
import { GrammarTipSteps } from "@zoonk/learn/language/grammar-tip/grammar-tip-steps";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { RichInlineSegments } from "@zoonk/learn/rich-text/rich-inline-segments";
import { RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";
import { SpokenMath } from "@zoonk/learn/rich-text/spoken-math";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { cn } from "@zoonk/ui/lib/utils";
import { TextQuoteIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlayerContentFrame } from "../components/step-layouts";
import { getLessonRecap, getRecapMark } from "./_utils/lesson-aside";
import { type ExplainingStep, getExplanationsAfter } from "./_utils/lesson-steps";
import { useLessonPlayer } from "./lesson-player-context";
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

export function LessonRecap({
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

export function useScreenRecap() {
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
