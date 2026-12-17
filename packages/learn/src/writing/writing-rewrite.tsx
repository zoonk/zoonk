"use client";

import { useExtracted } from "next-intl";
import { SignUpMainLink } from "../_components/subscribe-gate";
import { TaskMainButton } from "../shell/task-frame";

export type RefusedRewrite = "failed" | "signUpRequired";

/** A guest past the day's free grading is offered an account in its place. */
export function RewriteButton({
  busy,
  onRewrite,
  refused,
}: {
  busy: boolean;
  onRewrite: () => void;
  refused: RefusedRewrite | null;
}) {
  const t = useExtracted();

  return refused === "signUpRequired" ? (
    <SignUpMainLink />
  ) : (
    <TaskMainButton busy={busy} onClick={onRewrite}>
      {t("Rewrite")}
    </TaskMainButton>
  );
}

/** Why the press opened nothing, over the bar. */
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
