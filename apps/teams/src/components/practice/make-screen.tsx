"use client";

import { readCarriedNeed } from "@/components/library/carried-need";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { DescribeScreen } from "./describe-screen";
import { makeSituationAction } from "./own-actions";
import { usePracticeCosts } from "./practice-costs";

export function MakeScreen({ company, currency }: { company: string; currency: string }) {
  const t = useExtracted();
  const typed = useFirstValue(readCarriedNeed);
  const { chat } = usePracticeCosts(currency);

  return (
    <DescribeScreen
      action={t({
        description: "A button. Has a conversation to practice written from what somebody typed.",
        message: "Make it",
      })}
      company={company}
      cost={chat}
      defaultValue={typed}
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
