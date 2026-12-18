"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListRowButton } from "./list-group";
import { useStopStart } from "./use-stop-start";

export function StepOpenFailed({ className }: { className?: string }) {
  const t = useExtracted();

  return (
    <p className={cn("text-destructive-text text-xs leading-4", className)} role="alert">
      {t("We couldn’t open this step. Try again.")}
    </p>
  );
}

export function StepStartRow({
  children,
  className,
  start,
}: {
  children: React.ReactNode;
  className?: string;
  start: () => Promise<boolean>;
}) {
  const { failed, open, pending } = useStopStart(start);

  return (
    <>
      <ListRowButton
        aria-busy={pending || undefined}
        className={className}
        disabled={pending}
        onClick={open}
      >
        {children}
      </ListRowButton>
      {failed && <StepOpenFailed className="-mt-0.5 pb-2.75 pl-7" />}
    </>
  );
}
