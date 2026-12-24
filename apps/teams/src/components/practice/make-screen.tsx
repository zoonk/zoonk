"use client";

import { useExtracted } from "next-intl";
import { DescribeScreen } from "./describe-screen";
import { makeSituationAction } from "./own-actions";

/** One sentence makes a conversation the whole team can practice, once it passes its own test. */
export function MakeScreen({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <DescribeScreen
      action={t({
        description: "A button. Has a conversation to practice written from what somebody typed.",
        message: "Make it",
      })}
      company={company}
      onSend={(description) =>
        makeSituationAction({ company, description, requestId: crypto.randomUUID() })
      }
      placeholder={t("A customer who wants a refund after 45 days")}
      title={t({
        description: "Over a field: the difficult conversation a team should practice.",
        message: "What should your team be ready for?",
      })}
    />
  );
}
