"use client";

import { useCompany } from "@/components/app/company-context";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DescribeScreen } from "./describe-screen";
import { startOwnAction } from "./own-actions";
import { QuietLine } from "./practice-parts";

/** Something real, coming up, in their own words. It's theirs alone. */
export function OwnScreen({ company }: { company: string }) {
  const t = useExtracted();
  const leads = useCompany()?.current.leads ?? false;

  return (
    <DescribeScreen
      action={t({
        description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
        message: "Start",
      })}
      company={company}
      onSend={(description) => startOwnAction({ company, description, runId: crypto.randomUUID() })}
      placeholder={
        leads
          ? t({
              description:
                "An example in a field, for whoever leads a team: a conversation they have to have and what they can offer. Use a name common where the language is spoken. “Lead” is an offer to that person.",
              message:
                "Tomorrow I have to tell Rafa he didn’t get the job. He can lead the Albany project instead.",
            })
          : t({
              description:
                "An example in a field: a conversation somebody has to have at work and what they can offer.",
              message:
                "Tomorrow I have to tell a customer their table is two weeks late. I can lend them one until then.",
            })
      }
      title={t({
        description: "Asks somebody at work which difficult conversation they have to have soon.",
        message: "What do you have coming up?",
      })}
    >
      <QuietLine icon={<EyeOffIcon aria-hidden="true" />}>{t("Only you see it")}</QuietLine>
    </DescribeScreen>
  );
}
