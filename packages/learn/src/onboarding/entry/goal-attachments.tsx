"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { useExtracted } from "next-intl";
import {
  startTransition,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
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
import { MaterialNotices, SignUpPrompt, useShownUploads } from "./attach-notices";
import { AttachedChips } from "./attached-chips";
import { carryMaterial, takeCarriedMaterial } from "./carried-material";
import { GoalEntry } from "./goal-entry";
import { useGoalFieldAction } from "./goal-field";
import { GoalLimitBar } from "./goal-limit-notice";
import { type StartAttachment, type StartMaterial } from "./material-goal";
import { Paperclip } from "./paperclip";
import { PastedTextSheet } from "./pasted-text-sheet";
import { useAttachMaterial } from "./use-attach-material";
import { useFollowReading } from "./use-follow-reading";
import { usePastedText } from "./use-pasted-text";

type HeldSend = { attached: StartAttachment[]; typed: string };

/**
 * A goal that waited for its material goes once React commits, never straight from the wait. Leaving
 * Start waits for the material too, so both land in one commit: a hidden Start runs no effects, and
 * Activity clears what it held as it hides, so a learner who left sends nothing, even once back.
 */
function useHeldSend(onSubmit: (sent: HeldSend) => void) {
  const held = useRef<HeldSend | null>(null);
  const shown = useRef(false);
  const [ready, setReady] = useState(0);
  const submit = useEffectEvent(onSubmit);

  useEffect(() => {
    shown.current = true;

    return () => {
      shown.current = false;
      held.current = null;
    };
  }, []);

  useEffect(() => {
    const sent = held.current;
    held.current = null;

    if (sent && ready > 0) {
      submit(sent);
    }
  }, [ready]);

  return (sent: HeldSend) => {
    if (shown.current) {
      held.current = sent;
      setReady((count) => count + 1);
    }
  };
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

function useUnsentMaterial({
  attached,
  goal,
  setAttached,
  storage,
}: Pick<StartMaterial, "attached" | "setAttached" | "storage"> & {
  goal: ReturnType<typeof useGoalFieldAction>;
}) {
  const [saveFailed, setSaveFailed] = useState(false);
  const field = goal.field.ref;

  const restoreLocal = useEffectEvent(() => {
    const local = storage?.open();

    if (local) {
      if (!field.current?.value) {
        goal.replace(local.words);
      }

      setAttached((current) =>
        [...local.items, ...current.filter((item) => item.held || item.adding)].slice(
          0,
          MAX_GOAL_SOURCES,
        ),
      );
    }

    return Boolean(local);
  });

  useLayoutEffect(() => {
    const input = field.current;

    if (!storage || !input || restoreLocal()) {
      return;
    }

    const save = () => {
      void storage.save(attached, input.value).then((ok) => setSaveFailed(!ok));
    };

    save();
    input.addEventListener("input", save);
    return () => input.removeEventListener("input", save);
  }, [attached, field, storage]);

  return saveFailed;
}

function AttachableGoalEntry({
  attach,
  canAttach,
  defaultGoal,
  error,
  fromSharedPlan,
  material: { attached, setAttached, settle, storage },
  onSendReady,
  onSubmit,
  routes,
  showWaiting,
  waiting,
}: {
  attach: GoalAttachActions;
  canAttach: boolean;
  defaultGoal: string;
  error: GoalError | null;
  fromSharedPlan: boolean;
  material: Pick<StartMaterial, "attached" | "setAttached" | "settle" | "storage">;
  /** Hands its send to words picked outside the box, such as an example beside it. */
  onSendReady?: (send: (words: string) => void) => void;
  onSubmit: (sent: { attached: StartAttachment[]; typed: string }) => void;
  routes: OnboardingRoutes;
  /** Shown from inside a transition, while a sent goal waits for its material. */
  showWaiting: (waiting: boolean) => void;
  /**
   * The goal waits for its material and goes as the box shows it, so nothing can change the box
   * meanwhile: not its words, a text put back in them, an example or a second send.
   */
  waiting: boolean;
}) {
  const locale = useAppLocale();
  const uploads = useShownUploads();
  // At the upload limit the paperclip leaves the box: the limit shows under it untapped.
  const capped = Boolean(uploads?.limit) && canAttach;
  const [added, setAdded] = useState<AttachedSource | null>(null);
  const [heldWords, setHeldWords] = useState<string | null>(null);
  // Always drawn, so it hears focus on the chips that come and go inside it.
  const entry = useRef<HTMLDivElement>(null);
  const paperclip = useRef<HTMLInputElement & HTMLButtonElement>(null);
  const holdSend = useHeldSend(onSubmit);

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
  const send = (words: string) => {
    if (waiting) {
      return;
    }

    if (!canAttach && attached.length > 0) {
      carryMaterial({ items: attached, words });
      globalThis.location.assign(routes.signUp);
      return;
    }

    startTransition(() => setHeldWords(words));

    startTransition(async () => {
      showWaiting(true);
      const ready = await material.prepare().catch(() => null);

      // Everything sent was taken out while it waited, and no words went with it: nothing to send.
      if (ready && (ready.length > 0 || words.trim())) {
        startTransition(() => holdSend({ attached: ready, typed: words }));
      }
    });
  };

  const goal = useGoalFieldAction({ canSendEmpty: attached.length > 0, onSend: send });

  const t = useExtracted();
  const saveFailed = useUnsentMaterial({ attached, goal, setAttached, storage });

  useTakeCarried({ goal, setItems: setAttached });

  /** An example goes as the box shows it, so it's written in the words before it's sent. */
  const pick = (example: string) => {
    if (!waiting) {
      goal.replace(example);
      goal.send(example);
    }
  };

  useEffect(() => {
    onSendReady?.(pick);
  });

  // Not the next chip's Remove: a learner still pressing Enter would remove what they added.
  useFocusOnRemovedControl(entry, () =>
    paperclip.current && !paperclip.current.disabled ? paperclip.current : goal.field.ref.current,
  );

  const pasted = usePastedText({ attached, goal, material });

  const notices = (
    <MaterialNotices added={added} attached={attached} capped={capped} failure={material.failure}>
      {saveFailed && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("We couldn't save your material.")}
        </p>
      )}
      {material.asksAccount && (
        <SignUpPrompt
          holding={attached.length > 0}
          onLeave={() => carryMaterial({ items: attached, words: pasted.readWords() })}
          signUpHref={routes.signUp}
        />
      )}
    </MaterialNotices>
  );

  return (
    <div className="contents" ref={entry}>
      <GoalEntry
        defaultGoal={heldWords ?? defaultGoal}
        error={error}
        fromSharedPlan={fromSharedPlan}
        goal={goal}
        hasAccount={canAttach}
        onPick={pick}
        material={{
          asksAccount: material.asksAccount,
          chips: attached.length > 0 && (
            <AttachedChips items={attached} onOpen={pasted.open} onRemove={material.remove} />
          ),
          notices,
          onDropFiles: material.addFiles,
          onPaste: pasted.paste,
          onUndo: pasted.undo,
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
        fits={pasted.fits && !waiting}
        item={pasted.opened}
        onClose={pasted.close}
        onPutBack={pasted.putBack}
        onRemove={pasted.remove}
      />
    </div>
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
