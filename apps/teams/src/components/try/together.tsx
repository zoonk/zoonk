"use client";

import { PickSide } from "@/components/practice/colleague-choice";
import { AnswererPart, OtherPersonPart } from "@/components/practice/colleague-parts";
import { getOtherPhonePath, getTriedPath } from "@/lib/try-paths";
import { type getReadyRoles } from "@zoonk/core/teams/try/practice-with-visitor";
import { TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";

type Roles = NonNullable<ReturnType<typeof getReadyRoles>>;

/** It costs nothing, so there's always one to try. */
export function Together({
  need,
  readyId,
  roles: { answers, plays },
  side,
}: {
  need: string;
  readyId: string;
  roles: Roles;
  side: "answer" | "play" | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const exitHref = getTriedPath(need);

  if (side === "play") {
    return (
      <OtherPersonPart
        exitHref={exitHref}
        footer={<TaskMainLink href={exitHref}>{t("Hang up")}</TaskMainLink>}
        part={plays}
      />
    );
  }

  if (side === "answer") {
    return (
      <AnswererPart
        exitHref={exitHref}
        footer={<TaskMainLink href={exitHref}>{t("We’re done")}</TaskMainLink>}
        practice={answers}
      />
    );
  }

  return (
    <PickSide
      exitHref={exitHref}
      onPick={(picked) => router.push(getOtherPhonePath(readyId, need, picked))}
      person={answers.person}
      title={answers.title}
    />
  );
}
