"use client";

import { useExtracted } from "next-intl";
import { SignUpMainLink } from "../_components/subscribe-gate";
import { TaskMainButton } from "../shell/task-frame";

export type RefusedRewrite = "failed" | "signUpRequired";

export function RewriteButton({
  busy,
  disabled = false,
  onRewrite,
  refused,
}: {
  busy: boolean;
  disabled?: boolean;
  onRewrite: () => void;
  refused: RefusedRewrite | null;
}) {
  const t = useExtracted();

  return refused === "signUpRequired" ? (
    <SignUpMainLink />
  ) : (
    <TaskMainButton busy={busy} disabled={disabled} onClick={onRewrite}>
      {t("Rewrite")}
    </TaskMainButton>
  );
}

/** Changes made after a send whose answer was lost: the grade is the first text's. */
export function UnsentNote() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {t("This grade is for the version you sent first. Your changes are kept for your rewrite.")}
    </p>
  );
}

export function RewriteNote({ refused }: { refused: RefusedRewrite }) {
  const t = useExtracted();

  return refused === "failed" ? (
    <p className="text-destructive-text text-sm" role="alert">
      {t("That didn’t go through. Try again in a moment.")}
    </p>
  ) : (
    <p className="text-sm" role="status">
      {t("This needs a free account")}
    </p>
  );
}
