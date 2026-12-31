"use client";

import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { ListRowButton } from "./list-group";
import { useStopStart } from "./use-stop-start";

function useStepOpenFailedText() {
  const t = useExtracted();
  return t("We couldn’t open this step. Try again.");
}

/** For a step whose own screen is gone by the time it fails. */
export function useStepOpenFailedToast() {
  const text = useStepOpenFailedText();
  return () => showErrorToast(text);
}

export function StepOpenFailed({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  const text = useStepOpenFailedText();

  return (
    <p
      className={cn("text-destructive-text text-xs leading-4", className)}
      role="alert"
      style={style}
    >
      {text}
    </p>
  );
}

export function StepStartRow({
  children,
  chevron,
  className,
  errorClassName,
  errorStyle,
  start,
}: {
  children: React.ReactNode;
  chevron?: boolean;
  className?: string;
  errorClassName?: string;
  errorStyle?: React.CSSProperties;
  start: () => Promise<boolean>;
}) {
  const { failed, open, pending } = useStopStart(start);

  return (
    <>
      <ListRowButton
        aria-busy={pending || undefined}
        chevron={chevron}
        className={className}
        disabled={pending}
        onClick={open}
      >
        {children}
      </ListRowButton>
      {failed && (
        <StepOpenFailed className={cn("-mt-0.5 pb-2.75 pl-7", errorClassName)} style={errorStyle} />
      )}
    </>
  );
}
