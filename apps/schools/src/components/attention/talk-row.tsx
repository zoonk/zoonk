"use client";

import { getStudentPath } from "@/lib/school-paths";
import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import { CircleIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "../class/face";
import { sayItHelpedAction, tickTalkAction } from "./talk-actions";
import { useReasonText } from "./use-reason-text";
import { useTalkChange } from "./use-talk-change";

type Change = (changed: Partial<TalkRow> | null) => void;

/** Two weeks after a step was done. Yes takes them off, and no asks for another step. */
function DidItHelp({
  onChange,
  onStale,
  talk: { lookAgainOn, nextStep, personId },
}: {
  onChange: Change;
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

  return (
    <div className="flex flex-col gap-2">
      <p className="text-base wrap-anywhere">{nextStep}</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="me-2 text-sm font-medium">{t("Did it help?")}</span>
        <Button disabled={pending} onClick={() => answer(false)} variant="outline">
          {t({
            description: "[pass-option] An answer to a question on the screen.",
            message: "No",
          })}
        </Button>
        <Button disabled={pending} onClick={() => answer(true)} variant="outline">
          {t({
            description: "[pass-option] An answer to a question on the screen.",
            message: "Yes",
          })}
        </Button>
      </div>
    </div>
  );
}

/** What was agreed, whose it is and the circle that says it's done. */
function NextStep({
  canChange,
  onChange,
  onPlan,
  onStale,
  talk: { nextStep, owner, personId, state },
}: {
  canChange: boolean;
  onChange: Change;
  onPlan: () => void;
  onStale: () => void;
  talk: TalkRow;
}) {
  const t = useExtracted();
  const { change, pending } = useTalkChange(onStale);
  const isDone = state === "done";

  return (
    <div className="flex items-center gap-3">
      <button
        aria-haspopup="dialog"
        className="focus-visible:ring-ring/50 hit-area relative min-w-0 flex-1 rounded-md text-start text-base wrap-anywhere outline-none focus-visible:ring-[3px]"
        disabled={!canChange}
        onClick={onPlan}
        type="button"
      >
        {nextStep}
      </button>
      {owner && (
        <span className="flex shrink-0 items-center gap-2">
          <Face initials={owner.initials} />
          <span className="text-muted-foreground text-sm max-lg:sr-only">{owner.name}</span>
        </span>
      )}
      <Button
        aria-label={t({
          description: "[toggle] A step about a student was done.",
          message: "Mark as done",
        })}
        aria-pressed={isDone}
        disabled={!canChange || pending}
        icon={
          isDone ? (
            <DoneMark className="size-5" />
          ) : (
            <CircleIcon aria-hidden="true" className="text-input size-6" />
          )
        }
        onClick={() =>
          change(() => tickTalkAction({ isDone: !isDone, nextStep: nextStep ?? "", personId }), {
            onDone: () => onChange({ state: isDone ? "planned" : "done" }),
          })
        }
        size="icon-bar"
        variant="ghost"
      />
    </div>
  );
}

/** One student of the week's talk: what was seen, then what's next. */
export function TalkItem({
  canChange,
  languages,
  onChange,
  onPlan,
  onStale,
  talk,
}: {
  canChange: boolean;
  languages: string[];
  onChange: Change;
  onPlan: () => void;
  /** Somebody changed this step first, so what's on the screen is read again. */
  onStale: () => void;
  talk: TalkRow;
}) {
  const t = useExtracted();
  const toText = useReasonText(languages);
  const { className, initials, name, personId, reasons, scale, state } = talk;

  return (
    <li className="border-border flex flex-col gap-3 border-b py-4 last:border-b-0 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex min-w-0 flex-1 gap-3.5">
        <Face className="size-10 text-sm" initials={initials} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex flex-wrap items-baseline gap-x-2.5">
            <LearnLink
              className="text-base font-medium wrap-anywhere"
              href={getStudentPath(personId)}
            >
              {name}
            </LearnLink>
            <span className="text-muted-foreground font-mono text-xs">{className}</span>
          </p>
          {reasons.map((reason) => {
            const text = toText(reason, scale);

            return (
              <p className="text-muted-foreground text-sm wrap-anywhere" key={text}>
                {text}
              </p>
            );
          })}
        </div>
      </div>
      <div className="max-sm:ps-13.5 sm:w-80 sm:shrink-0">
        {state === "new" && canChange && (
          <Button aria-haspopup="dialog" onClick={onPlan} variant="outline">
            {t({ description: "What a team does next about a student.", message: "Next step" })}
          </Button>
        )}
        {state === "back" && canChange && (
          <DidItHelp onChange={onChange} onStale={onStale} talk={talk} />
        )}
        {(state === "planned" || state === "done") && (
          <NextStep
            canChange={canChange}
            onChange={onChange}
            onPlan={onPlan}
            onStale={onStale}
            talk={talk}
          />
        )}
      </div>
    </li>
  );
}
