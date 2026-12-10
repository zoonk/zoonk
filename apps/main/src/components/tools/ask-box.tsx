"use client";

import { createOnboardingGoalsAction } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-actions";
import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { useRouter } from "@/i18n/navigation";
import { useSendGoal } from "@/lib/goals/use-send-goal";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import { TOOL_ATTACH_ACTIONS } from "@/lib/tools/tool-attach-actions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type CreateGoalsOutcome } from "@zoonk/learn/onboarding/onboarding-actions";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ToolAttachmentsSlot } from "./use-tool-attachments";

type Refusal = "account" | "failed";

/**
 * Ask a question: typed words take the goal box's way, where a question becomes a short lesson
 * that explains it. A photo of a page (with a question about it, or none) is explained from what
 * the page says, privately: the explanation is the learner's alone.
 */
export function AskBox({ id }: { id?: string }) {
  const t = useExtracted("askBox");
  const locale = useAppLocale();
  const router = useRouter();
  const signUp = useSignUpHref();
  const sendGoal = useSendGoal();
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const thisPage = t({
    description:
      "The Ask a question box's button when the learner attached a photo of a page and typed nothing: explain what's on it.",
    message: "Explain this page",
  });

  const explainPage = async ({ sourceIds, words }: { sourceIds: string[]; words: string }) => {
    const question = words || thisPage;
    const guest = await ensureGuestSession().catch(() => null);

    const outcome: CreateGoalsOutcome =
      guest?.status === "ready"
        ? await createOnboardingGoalsAction({
            goals: [
              {
                details: { question },
                kind: "explain",
                language: locale,
                prompt: question,
                title: question,
              },
            ],
            sourceIds,
            timeZone: getLocalTimeZone(),
          }).catch((): CreateGoalsOutcome => ({ status: "failed" }))
        : { status: "failed" };

    if (outcome.status === "created") {
      router.push(`/explain/${outcome.goalId}`);
      return;
    }

    setRefusal(outcome.status === "limitReached" ? "account" : "failed");
  };

  const box = useToolBox({
    attach: TOOL_ATTACH_ACTIONS,
    language: locale,
    onFailed: () => setRefusal("failed"),
    onSend: async (sent) => {
      setRefusal(null);

      if (sent.sourceIds.length > 0) {
        await explainPage(sent);
        return;
      }

      sendGoal(sent.words);
    },
  });

  return (
    <div className="flex w-full flex-col gap-3" data-slot="ask-box">
      <ToolBox
        attachLabel={t("Add a photo or a file")}
        box={box}
        chips={<ToolAttachmentsSlot box={box} part="chips" standalone />}
        example={t({
          description:
            "The example in the Ask a question box, after “Explain”: something a student asks.",
          message: "how inflation works",
        })}
        id={id}
        label={t({
          description:
            "The Ask a question box starts with this word; the visitor types what to explain after it, as in “Explain how inflation works”.",
          message: "Explain",
        })}
        submit={
          box.hasMaterial && !box.hasWords
            ? thisPage
            : t({ description: "The Ask a question box's button.", message: "Explain it" })
        }
      />

      <ToolAttachmentsSlot box={box} part="notices" standalone />

      {refusal === "account" && (
        <p className="text-muted-foreground text-sm" role="alert">
          <a className="text-foreground font-medium underline underline-offset-4" href={signUp}>
            {t("Create a free account")}
          </a>{" "}
          {t({
            description:
              "After the link “Create a free account”, when a visitor without one asks for more explanations.",
            message: "to ask more.",
          })}
        </p>
      )}

      {refusal === "failed" && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("We couldn't send your question. Try again.")}
        </p>
      )}
    </div>
  );
}
