"use client";

import { getStudentPath } from "@/lib/school-paths";
import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";
import { sayItHelpedAction } from "./talk-actions";
import { useReasonText } from "./use-reason-text";
import { useTalkChange } from "./use-talk-change";

/** Null takes the student off the list. */
export type TalkChange = (changed: Partial<TalkRow> | null) => void;

/** Two weeks after a step was done. Yes takes them off, and no asks for another step. */
function DidItHelp({
  onChange,
  onStale,
  talk: { lookAgainOn, nextStep, personId },
}: {
  onChange: TalkChange;
  onStale: () => void;
  talk: TalkRow;
}) {
  const t = useExtracted();
  const { change, pending } = useTalkChange(onStale);

  const answer = (helped: boolean) =>
    change(
      () =>
        sayItHelpedAction({
          helped,
          lookAgainOn: lookAgainOn ?? "",
          nextStep: nextStep ?? "",
          personId,
        }),
      {
        onDone: () =>
          onChange(
            helped ? null : { lookAgainOn: null, nextStep: null, owner: null, state: "new" },
          ),
      },
    );

  const button = {
    className: ON_COVER_CLASS,
    disabled: pending,
    size: "lg",
    variant: "outline",
  } as const;

  return (
    <>
      <Button {...button} onClick={() => answer(true)}>
        {t({ description: "[pass-option] An answer to a question on the screen.", message: "Yes" })}
      </Button>
      <Button {...button} onClick={() => answer(false)}>
        {t({ description: "[pass-option] An answer to a question on the screen.", message: "No" })}
      </Button>
    </>
  );
}

/** One student the team decides about now: what was seen, and what's next. */
export function TalkCover({
  canChange,
  languages,
  onChange,
  onPlan,
  onStale,
  pager,
  talk,
}: {
  canChange: boolean;
  languages: string[];
  onChange: TalkChange;
  onPlan: () => void;
  /** Somebody changed this step first, so what's on the screen is read again. */
  onStale: () => void;
  /** Goes to the next one and decides nothing about this one. */
  pager: React.ReactNode;
  talk: TalkRow;
}) {
  const t = useExtracted();
  const toText = useReasonText(languages);
  const { className, name, nextStep, personId, reasons, scale, state } = talk;
  const isBack = state === "back";
  const seen = reasons.map((reason) => toText(reason, scale));

  const next = canChange && (
    <EnterButton aria-haspopup="dialog" onClick={onPlan} size="lg">
      {t({
        description: "On a button. Picks what a team does next about the student on the screen.",
        message: "What’s next?",
      })}
    </EnterButton>
  );

  return (
    <SchoolCover
      actions={
        isBack && canChange ? (
          <DidItHelp onChange={onChange} onStale={onStale} talk={talk} />
        ) : (
          next || undefined
        )
      }
      art={<CoverFaces people={[{ id: personId, name }]} />}
      chip={pager}
      ground="needed"
      line={<FactSegments facts={[className, isBack && nextStep, ...seen]} />}
      note={
        <LearnLink
          className="hit-area focus-visible:ring-ring/50 relative rounded-md outline-none hover:underline focus-visible:ring-[3px]"
          href={getStudentPath(personId)}
        >
          {t({
            description: "Opens a student's own page. {name} is the student.",
            message: "{name}’s page",
            values: { name },
          })}
        </LearnLink>
      }
      title={
        isBack
          ? t({
              description:
                "Two weeks after a school did something about a student. {name} is the student.",
              message: "Did it help {name}?",
              values: { name },
            })
          : name
      }
    />
  );
}
