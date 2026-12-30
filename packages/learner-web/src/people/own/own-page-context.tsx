"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { createContext, use, useOptimistic, useRef, useState, useTransition } from "react";
import { type OwnPageOutcome } from "./own-page-outcome";
import { showPageAgainAction } from "./show-page-again-action";

const CHECK_BRANDS_MS = 4000;
const FAILED = { status: "failed" } as const;
const ALL_SAVED = Promise.resolve(true);

export type PageEdit = (page: OwnPage) => OwnPage;

type HeldEdit = { edit: PageEdit; saved: OwnPage };

type OwnPageState = {
  edit: (edit: PageEdit) => void;
  /** Keeps an edit on the screen once its transition is over, and gives back the way to drop it. */
  hold: (edit: PageEdit) => () => void;
  /** Where the page is: `/@name`, or `/page` until there's a username. */
  home: string;
  page: OwnPage;
  /** Marks these words wherever they are in a field, until they're changed. */
  refuse: (texts: readonly string[]) => void;
  refused: readonly string[];
  track: (request: Promise<OwnPageOutcome>) => void;
  /** Waits for every change on its way, and says whether they all saved. */
  untilSaved: () => Promise<boolean>;
};

const OwnPageContext = createContext<OwnPageState | null>(null);

/** Held over every tab, so a change shows on the next one before it's saved. */
export function OwnPageProvider({
  children,
  home,
  page: saved,
}: {
  children: React.ReactNode;
  home: string;
  page: OwnPage;
}) {
  const [refused, setRefused] = useState<readonly string[]>([]);
  const [held, setHeld] = useState<readonly HeldEdit[]>([]);
  // One that failed counts until the last one on its way is back: only then does the screen show it.
  const saving = useRef(ALL_SAVED);

  usePoll({
    active:
      saved.experience.some(({ roles }) => roles.some((role) => role.isFindingBrand)) &&
      held.length === 0,
    intervalMs: CHECK_BRANDS_MS,
    onPoll: () => showPageAgainAction(),
    startNow: false,
  });

  // A page read since has them saved already.
  const known = held
    .filter((edit) => edit.saved === saved)
    .reduce((current, { edit }) => edit(current), saved);

  const [page, edit] = useOptimistic(known, (current: OwnPage, change: PageEdit) =>
    change(current),
  );

  const hold = (change: PageEdit) => {
    const added = { edit: change, saved };
    setHeld((current) => [...current.filter((item) => item.saved === saved), added]);
    return () => setHeld((current) => current.filter((item) => item !== added));
  };

  const track = (request: Promise<OwnPageOutcome>) => {
    const earlier = saving.current;

    const all = safeAsync(() => request).then(
      async ({ data }) => (await earlier) && data?.status === "saved",
    );

    saving.current = all;

    void all.then(() => {
      if (saving.current === all) {
        saving.current = ALL_SAVED;
      }
    });
  };

  const untilSaved = () => saving.current;

  return (
    <OwnPageContext
      value={{ edit, hold, home, page, refuse: setRefused, refused, track, untilSaved }}
    >
      {children}
    </OwnPageContext>
  );
}

function useOwnPageState(): OwnPageState {
  const state = use(OwnPageContext);

  if (!state) {
    throw new Error("This belongs on one's own page");
  }

  return state;
}

export function useOwnPage(): Pick<
  OwnPageState,
  "home" | "page" | "refuse" | "refused" | "untilSaved"
> {
  return useOwnPageState();
}

/** Why a change was turned down. Null for one that saved, or that failed for no reason of theirs. */
export function useOutcomeWords(): Record<OwnPageOutcome["status"], string | null> {
  const t = useExtracted();

  return {
    failed: null,
    full: t({
      description: "When somebody's page already holds as many things as it can.",
      message: "Your page is full. Remove something first.",
    }),
    limited: t({
      description: "When somebody changed their public page too many times today.",
      message: "That’s a lot of changes for one day. Try again tomorrow.",
    }),
    pictureRefused: t({
      description: "When a picture somebody chose for their public page breaks the rules.",
      message: "That picture can’t go on a public page. Try another one.",
    }),
    refused: t({
      description:
        "When words somebody wrote for their public page break the rules, such as an insult.",
      message: "Those words can’t go on a public page. Try different ones.",
    }),
    saved: null,
  };
}

/** Says why a change didn't go through, in a toast, so nothing on the screen moves for it. */
function useShowOutcome() {
  const outcomeWords = useOutcomeWords();
  const saveFailed = useChangeSaveFailed();

  return ({ status }: OwnPageOutcome) => {
    const words = outcomeWords[status];

    if (words) {
      showErrorToast(words);
    } else if (status === "failed") {
      saveFailed();
    }
  };
}

/**
 * Saves a change to the page. With `edit` it shows at once and goes back if it didn't save;
 * `onSaved` runs once it did, such as to close the sheet that waited for it. `typed` is what the
 * fields on screen say and `rows` the things that mark themselves: when one of them is refused it
 * says so, and a toast says the rest.
 */
export function usePageSave() {
  const { edit, hold, refuse, track } = useOwnPageState();
  const showToast = useShowOutcome();
  const [isPending, startTransition] = useTransition();

  const showOutcome = (
    outcome: OwnPageOutcome,
    { rows, typed }: { rows: readonly string[]; typed: readonly (string | null)[] },
  ) => {
    if (outcome.status === "refused") {
      refuse(outcome.texts);

      if (
        outcome.texts.some((text) => typed.includes(text)) ||
        outcome.ids.some((id) => rows.includes(id))
      ) {
        return;
      }
    }

    showToast(outcome);
  };

  const save = ({
    action,
    edit: change,
    onRefused,
    onSaved,
    rows = [],
    typed = [],
  }: {
    action: () => Promise<OwnPageOutcome>;
    edit?: PageEdit;
    onRefused?: () => void;
    onSaved?: () => void;
    rows?: readonly string[];
    typed?: readonly (string | null)[];
  }) => {
    startTransition(async () => {
      if (change) {
        edit(change);
      }

      const request = action();
      track(request);
      const { data } = await safeAsync(() => untilNavigation(request));

      // Closing a sheet that has an address is a navigation too, and what it changed is still here.
      if (data === LEFT) {
        const drop = change && hold(change);

        void safeAsync(() => request).then(({ data: late }) => {
          showOutcome(late ?? FAILED, { rows, typed });

          if (late?.status !== "saved") {
            drop?.();
          }
        });

        return;
      }

      const outcome = data ?? FAILED;
      showOutcome(outcome, { rows, typed });

      if (outcome.status === "saved") {
        onSaved?.();
      } else if (outcome.status === "refused") {
        onRefused?.();
      }
    });
  };

  return { isPending, save };
}
