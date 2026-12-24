"use client";

import { PickSide } from "@/components/practice/colleague-choice";
import { AnswererPart, OtherPersonPart } from "@/components/practice/colleague-screens";
import { START_PATH } from "@/lib/site-paths";
import { getOtherPhonePath } from "@/lib/try-paths";
import { type getReadyRoles } from "@zoonk/core/teams/try/practice-with-visitor";
import { TaskMainLink } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";

type Roles = NonNullable<ReturnType<typeof getReadyRoles>>;

/** The same conversation with somebody beside them. It costs nothing, so there's always one to try. */
export function Together({
  readyId,
  roles: { answers, plays },
  side,
}: {
  readyId: string;
  roles: Roles;
  side: "answer" | "play" | null;
}) {
  const t = useExtracted();
  const router = useRouter();

  if (side === "play") {
    return (
      <OtherPersonPart
        exitHref={START_PATH}
        footer={<TaskMainLink href={START_PATH}>{t("Hang up")}</TaskMainLink>}
        part={plays}
      />
    );
  }

  if (side === "answer") {
    return (
      <AnswererPart
        exitHref={START_PATH}
        footer={<TaskMainLink href={START_PATH}>{t("We’re done")}</TaskMainLink>}
        practice={answers}
      />
    );
  }

  return (
    <PickSide
      exitHref={START_PATH}
      onPick={(picked) => router.push(getOtherPhonePath(readyId, picked))}
      person={answers.person}
      title={answers.title}
    />
  );
}
