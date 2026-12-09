"use client";

import { MAX_GOAL_PROMPT_LENGTH, MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { useExtracted } from "next-intl";
import { startTransition, useEffect, useEffectEvent, useRef, useState } from "react";
import { useFocusOnRemovedControl } from "../../_components/suggestion-focus";
import { useAppLocale } from "../../_utils/locale";
import { type GoalError, useGoalLimitWords } from "../goal-errors";
import {
  type AttachedSource,
  type GoalAttachActions,
  type OnboardingRoutes,
} from "../onboarding-actions";
import {
  OnboardingColumn,
  OnboardingDescription,
  OnboardingHeading,
  OnboardingTitle,
} from "../onboarding-frame";
import {
  AttachFailureNotice,
  SignUpPrompt,
  UploadsLeft,
  UploadsLimit,
  useShownUploads,
} from "./attach-notices";
import { AttachedChips, UnreadableNote, useMaterialFullLine } from "./attached-chips";
import { carryMaterial, takeCarriedMaterial } from "./carried-material";
import { GoalEntry } from "./goal-entry";
import { useGoalFieldAction } from "./goal-field";
import { GoalLimitBar } from "./goal-limit-notice";
import { type StartAttachment, type StartMaterial } from "./material-goal";
import { Paperclip } from "./paperclip";
import { PastedTextSheet } from "./pasted-text-sheet";
import { useAttachMaterial } from "./use-attach-material";
import { useFollowReading } from "./use-follow-reading";

/** Read by screen readers once material is in; keyed, so a second "Your text" is heard too. */
function AddedAnnouncement({ added }: { added: AttachedSource | null }) {
  const t = useExtracted();

  return (
    <p className="sr-only" role="status">
      {added && (
        <span key={added.id}>
          {t({
            description:
              "Read by screen readers once material is added. {title} is a file's name, a link or “Your text”.",
            message: "Added to your material: {title}",
            values: { title: added.title || t("Your text") },
          })}
        </span>
      )}
    </p>
  );
}

function fitsInWords({ item, words }: { item: StartAttachment | null; words: string }): boolean {
  const text = item?.text ?? "";
  const joined = words.trim() ? `${words.trimEnd()}\n${text}` : text;
  return Boolean(text) && joined.length <= MAX_GOAL_PROMPT_LENGTH;
}

/**
 * Counts each time Start is hidden or gone (Activity runs this as it hides), so words held for
 * material aren't sent after the learner left, even once they're back.
 */
function useLeaves() {
  const leaves = useRef(0);

  useEffect(
    () => () => {
      leaves.current += 1;
    },
    [],
  );

  return leaves;
}

/** Start opens with what a sign-up or another page's box carried here, once. */
function useTakeCarried({
  goal,
  setItems,
}: {
  goal: Pick<ReturnType<typeof useGoalFieldAction>, "field" | "replace">;
  setItems: React.Dispatch<React.SetStateAction<StartAttachment[]>>;
}) {
  const take = useEffectEvent(() => {
    const carried = takeCarriedMaterial();

    if (!carried) {
      return;
    }

    setItems((current) => [...current, ...carried.items].slice(0, MAX_GOAL_SOURCES));

    if (carried.words && !goal.field.ref.current?.value) {
      goal.replace(carried.words);
    }
  });

  useEffect(() => {
    take();
  }, []);
}

function AttachableGoalEntry({
  attach,
  canAttach,
  defaultGoal,
  error,
  fromSharedPlan,
  material: { attached, setAttached, settle },
  onSubmit,
  routes,
}: {
  attach: GoalAttachActions;
  canAttach: boolean;
  defaultGoal: string;
  error: GoalError | null;
  fromSharedPlan: boolean;
  material: Pick<StartMaterial, "attached" | "setAttached" | "settle">;
  onSubmit: (sent: { attached: StartAttachment[]; typed: string }) => void;
  routes: OnboardingRoutes;
}) {
  const locale = useAppLocale();
  const uploads = useShownUploads();
  // At the upload limit the paperclip leaves the box: the limit shows under it untapped.
  const capped = Boolean(uploads?.limit) && canAttach;
  const [added, setAdded] = useState<AttachedSource | null>(null);
  const [open, setOpen] = useState<{ fits: boolean; id: string } | null>(null);
  const [heldWords, setHeldWords] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const chips = useRef<HTMLDivElement>(null);
  const paperclip = useRef<HTMLInputElement & HTMLButtonElement>(null);
  const fullLine = useMaterialFullLine();
  const leaves = useLeaves();

  useFollowReading({ onSettled: settle, read: attach.readStatus, sources: attached });

  const material = useAttachMaterial({
    attach,
    canAttach,
    items: attached,
    language: locale,
    linksCapped: capped,
    maxSources: MAX_GOAL_SOURCES,
    onAdded: setAdded,
    setItems: setAttached,
  });

  /**
   * Material still on its way, or held on this device, goes in first, so the goal goes with all of
   * it; when any of it can't, nothing is sent. The form resets to `heldWords` as it sends, so words
   * that don't go stay in the box. A guest's material needs an account, which keeps it for them.
   */
  const send = async (words: string) => {
    if (!canAttach && attached.length > 0) {
      carryMaterial({ items: attached, words });
      globalThis.location.assign(routes.signUp);
      return;
    }

    const left = leaves.current;
    startTransition(() => setHeldWords(words));
    setWaiting(true);
    const ready = await material.prepare();
    setWaiting(false);

    if (ready && left === leaves.current) {
      onSubmit({ attached: ready, typed: words });
    }
  };

  const goal = useGoalFieldAction({
    canSendEmpty: attached.length > 0,
    defaultValue: heldWords ?? defaultGoal,
    onSend: (words) => void send(words),
  });

  useTakeCarried({ goal, setItems: setAttached });

  // Not the next chip's Remove: a learner still pressing Enter would remove what they added.
  useFocusOnRemovedControl(chips, () =>
    paperclip.current && !paperclip.current.disabled ? paperclip.current : goal.field.ref.current,
  );

  const opened = attached.find((item) => item.id === open?.id) ?? null;
  const readWords = () => goal.field.ref.current?.value ?? "";

  const openText = (id: string) => {
    const item = attached.find((current) => current.id === id) ?? null;
    setOpen({ fits: fitsInWords({ item, words: readWords() }), id });
  };

  const putBack = (item: StartAttachment) => {
    const words = readWords();
    setOpen(null);
    material.putBack(item.id);
    goal.fill(words.trim() ? `${words.trimEnd()}\n${item.text}` : (item.text ?? ""));
  };

  const notices = (
    <>
      <AddedAnnouncement added={attached.some((item) => item.id === added?.id) ? added : null} />
      <UnreadableNote items={attached} />
      <AttachFailureNotice failure={material.failure} />

      {attached.length >= MAX_GOAL_SOURCES && material.failure?.status !== "full" && (
        <p className="text-muted-foreground text-sm" role="status">
          {fullLine}
        </p>
      )}

      {material.asksAccount && (
        <SignUpPrompt
          onLeave={() => carryMaterial({ items: attached, words: readWords() })}
          signUpHref={routes.signUp}
        />
      )}

      {capped && <UploadsLimit />}

      {!capped && uploads && attached.some((item) => item.kind !== "text") && (
        <UploadsLeft allowance={uploads.allowance} />
      )}
    </>
  );

  return (
    <>
      <GoalEntry
        defaultGoal={heldWords ?? defaultGoal}
        error={error}
        fromSharedPlan={fromSharedPlan}
        goal={goal}
        hasAccount={canAttach}
        material={{
          chips: attached.length > 0 && (
            <div ref={chips}>
              <AttachedChips items={attached} onOpen={openText} onRemove={material.remove} />
            </div>
          ),
          notices,
          onDropFiles: material.addFiles,
          onPaste: material.paste,
          paperclip: !capped && (
            <Paperclip
              canAttach={canAttach}
              full={material.left <= 0}
              onAsk={material.askAccount}
              onFiles={material.addFiles}
              ref={paperclip}
            />
          ),
        }}
        sending={waiting}
        signUpHref={routes.signUp}
      />

      <PastedTextSheet
        fits={open?.fits ?? false}
        item={opened}
        onClose={() => setOpen(null)}
        onPutBack={putBack}
        onRemove={(id) => {
          setOpen(null);
          material.remove(id);
        }}
      />
    </>
  );
}

/** A learner who can't start another goal now sees only that: no box to type in, no examples. */
export function GoalStartEntry({
  atGoalLimit,
  ...entry
}: React.ComponentProps<typeof AttachableGoalEntry> & { atGoalLimit: boolean }) {
  return atGoalLimit ? <GoalLimitScreen /> : <AttachableGoalEntry {...entry} />;
}

const AT_ACTIVE_GOALS = { reason: "activeGoals" } as const;

function GoalLimitScreen() {
  const words = useGoalLimitWords()(AT_ACTIVE_GOALS);

  return (
    <OnboardingColumn bar={<GoalLimitBar limit={AT_ACTIVE_GOALS} />}>
      <OnboardingHeading>
        <OnboardingTitle>{words.title}</OnboardingTitle>
        {words.line && <OnboardingDescription>{words.line}</OnboardingDescription>}
      </OnboardingHeading>
    </OnboardingColumn>
  );
}
