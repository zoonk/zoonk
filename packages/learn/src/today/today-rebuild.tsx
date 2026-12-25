"use client";

import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useTransition } from "react";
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
export function TodayRebuild() {
  const words = useRebuildWords();
  const shown = useTodayScreen().today.rebuild;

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
