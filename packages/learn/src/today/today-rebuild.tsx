"use client";

import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
import { useRebuildWords } from "../plan/plan-rebuild-notice";
import { useTodayScreen } from "./today-context";

type RebuildState = "failed" | "preparing";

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

function RetryButton({ onRetried }: { onRetried: () => void }) {
  const t = useExtracted();
  const { actions } = useTodayScreen();
  const [retrying, startRetry] = useTransition();
  const saveFailed = useChangeSaveFailed();

  const retry = () => {
    startRetry(async () => {
      const { data: started } = await safeAsync(actions.retryRebuild);

      startRetry(() => {
        if (started) {
          onRetried();
          actions.reread();
        } else {
          saveFailed();
        }
      });
    });
  };

  return (
    <form action={retry} className="contents">
      <Button
        busy={retrying}
        icon={<RotateCcwIcon aria-hidden="true" />}
        size="sm"
        type="submit"
        variant="outline"
      >
        {t("Try again")}
      </Button>
    </form>
  );
}

/**
 * New lessons the learner asked for, as one row in the offer's slot until they're in: being written,
 * or stopped with Try again. Plan says the same in the same words.
 */
export function TodayRebuild({ asked = false }: { asked?: boolean }) {
  const words = useRebuildWords();
  const [retried, setRetried] = useState(false);
  const state = useRebuildState(asked);

  // A retry shows as preparing at once, until a read says how it's going.
  if (retried && state !== "failed") {
    setRetried(false);
  }

  const shown = retried ? "preparing" : state;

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
          <ListRowIcon className="text-warning">
            <TriangleAlertIcon />
          </ListRowIcon>
        )}
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription>{body}</ListRowDescription>
        {/* Under the words, as Plan's notice has it, so a narrow column never squeezes them. */}
        {shown === "failed" && (
          <span className="mt-2 flex">
            <RetryButton onRetried={() => setRetried(true)} />
          </span>
        )}
      </ListRowContent>
    </ListRow>
  );
}
