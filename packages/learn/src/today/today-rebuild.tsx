"use client";

import { type GoalRebuild } from "@zoonk/core/goals/country-contract";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { useChangeSaveFailed } from "../_components/save-error";
import {
  type StoppedRebuild,
  StoppedRebuildAction,
  StoppedRebuildMark,
  useRebuildWords,
} from "../plan/plan-rebuild-notice";
import { useTodayScreen } from "./today-context";

type RebuildState = Exclude<GoalRebuild, "none">;

/**
 * Follows the goal's rebuild as Today reads it. `asked` is a switch the learner just made here,
 * which shows as preparing until a read says how it's going; once a read saw it and it's gone, the
 * new lessons are in and nothing is left to say.
 */
function useRebuildState(asked: boolean): RebuildState | null {
  const saved = useTodayScreen().today.rebuild;
  const [seen, setSeen] = useState(false);

  if (saved !== null && !seen) {
    setSeen(true);
  }

  if (saved === null) {
    return asked && !seen ? "preparing" : null;
  }

  return saved;
}

function StoppedAction({ rebuild }: { rebuild: StoppedRebuild }) {
  const { actions } = useTodayScreen();
  const [retrying, startRetry] = useTransition();
  const saveFailed = useChangeSaveFailed();

  const retry = () => {
    startRetry(async () => {
      const { data: started } = await safeAsync(() => untilNavigation(actions.retryRebuild()));

      if (started === LEFT) {
        return;
      }

      startRetry(() => {
        if (started) {
          actions.reread();
        } else {
          saveFailed();
        }
      });
    });
  };

  return <StoppedRebuildAction onRetry={retry} rebuild={rebuild} retrying={retrying} />;
}

/**
 * New lessons the learner asked for, as one row in the offer's slot until they're in: being written,
 * or stopped with its way on (Try again, or an account for a guest). Plan says the same in the same
 * words.
 */
export function TodayRebuild({ asked = false }: { asked?: boolean }) {
  const words = useRebuildWords();
  const shown = useRebuildState(asked);

  if (shown === null) {
    return null;
  }

  const { body, title } = words[shown];

  return (
    <ListRow data-slot="suggestion-row" role="status">
      <ListRowLeading>
        {shown === "preparing" ? (
          <ListRowIcon>
            <Spinner className="size-4" />
          </ListRowIcon>
        ) : (
          <ListRowIcon>
            <StoppedRebuildMark rebuild={shown} />
          </ListRowIcon>
        )}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {body && <ListRowDescription>{body}</ListRowDescription>}
        {/* Under the words, as Plan's notice has it, so a narrow column never squeezes them. */}
        {shown !== "preparing" && (
          <span className="mt-2 flex">
            <StoppedAction rebuild={shown} />
          </span>
        )}
      </ListRowContent>
    </ListRow>
  );
}
