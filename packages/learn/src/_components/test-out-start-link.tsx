"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@zoonk/ui/components/alert-dialog";
import { cn } from "@zoonk/ui/lib/utils";
import { FastForwardIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { type HelpLimit, HelpLimitNotice } from "./help-limit-notice";
import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "./list-group";
import { StatusRegion } from "./status-region";

export type TestOutStart =
  | { limit: HelpLimit; status: "refused" }
  | { status: "failed" | "nothingToSkip" | "started" };

export function useTestOutStart(onStart: () => Promise<TestOutStart>) {
  const [result, setResult] = useState<TestOutStart | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => () => setResult(null), []);

  const start = () => {
    startTransition(async () => {
      setResult(await onStart().catch((): TestOutStart => ({ status: "failed" })));
    });
  };

  return { isPending, opening: isPending || result?.status === "started", result, start };
}

export function TestOutStartStatus({
  className,
  compact = false,
  isPending,
  result,
}: {
  className?: string;
  compact?: boolean;
  isPending: boolean;
  result: TestOutStart | null;
}) {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const shown = isPending ? null : result;

  return (
    <StatusRegion className={className} data-slot="test-out-start-status">
      {shown?.status === "refused" && (
        <HelpLimitNotice limit={shown.limit} linkComponent={LearnLink} routes={routes} />
      )}

      {shown?.status === "failed" && (
        <p className={cn("text-muted-foreground", compact ? "text-xs leading-4" : "text-sm")}>
          {t("The test didn't open. Try again.")}
        </p>
      )}
    </StatusRegion>
  );
}

export function TestOutStartRow({
  onStart,
  scope,
  title,
}: {
  onStart: () => Promise<TestOutStart>;
  scope: "chapter" | "unit";
  title: string;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const { isPending, opening, result, start } = useTestOutStart(onStart);

  const label =
    scope === "unit" ? t("Skip this unit with a test") : t("Skip this chapter with a test");

  return (
    <>
      <AlertDialog onOpenChange={setOpen} open={open}>
        <AlertDialogTrigger disabled={opening} render={<ListRowButton />}>
          <ListRowLeading>
            <ListRowIcon>
              <FastForwardIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle aria-live="polite">
              {opening ? t("Opening the test…") : label}
            </ListRowTitle>
          </ListRowContent>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>
              {scope === "unit"
                ? t("Pass the test to skip the rest of this unit.")
                : t("Pass the test to skip the rest of this chapter.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setOpen(false);
                start();
              }}
            >
              {t("Start the test")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TestOutStartStatus
        className="in-data-[list=panel]:px-4 [&:has(>*)]:pb-3"
        isPending={isPending}
        result={result}
      />
    </>
  );
}
