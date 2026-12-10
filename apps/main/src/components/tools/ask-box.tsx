"use client";

import { createOnboardingGoalsAction } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-actions";
import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { Link, useRouter } from "@/i18n/navigation";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import { TOOL_ATTACH_ACTIONS } from "@/lib/tools/tool-attach-actions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPastedTitle } from "@zoonk/learn/onboarding/entry/pasted-material";
import {
  type CreateGoalsOutcome,
  type GoalLimit,
  needsAccountFor,
} from "@zoonk/learn/onboarding/onboarding-actions";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ToolAttachmentsSlot } from "./use-tool-attachments";

type Refusal = Exclude<CreateGoalsOutcome, { status: "created" }>;

const LINK_CLASS = "text-foreground font-medium underline underline-offset-4";

const limitWords = createOnDemand(() => import("./ask-limit-words"));

function LimitLine({ limit }: { limit: GoalLimit }) {
  const t = useExtracted("askBox");
  const signUp = useSignUpHref();
  const needsAccount = needsAccountFor(limit.reason);
  const LimitWords = limitWords.useModule({ enabled: !needsAccount })?.AskLimitWords;

  if (needsAccount) {
    return (
      <p className="text-muted-foreground text-sm" role="alert">
        <a className={LINK_CLASS} href={signUp}>
          {t("Create a free account")}
        </a>{" "}
        {t({
          description:
            "After the link “Create a free account”, when a visitor without one asks for more explanations.",
          message: "to ask more.",
        })}
      </p>
    );
  }

  if (!LimitWords) {
    return null;
  }

  return (
    <p className="text-muted-foreground text-sm" role="alert">
      <LimitWords limit={limit} />
      {limit.reason === "monthlyExplanations" && (
        <>
          {" "}
          <Link className={LINK_CLASS} href="/subscription">
            {t("Subscribe")}
          </Link>
        </>
      )}
    </p>
  );
}

/**
 * Ask a question: typed words, a photo of a page or both become a short lesson that explains
 * them. A page is explained from what it says, privately: the explanation is the learner's alone.
 * The goal is named by the question's first line, cut to a title's length; the whole question is
 * what gets explained.
 */
export function AskBox({ id }: { id?: string }) {
  const t = useExtracted("askBox");
  const locale = useAppLocale();
  const router = useRouter();
  const [refusal, setRefusal] = useState<Refusal | null>(null);

  const thisPage = t({
    description:
      "The Ask a question box's button when the learner attached a photo of a page and typed nothing: explain what's on it.",
    message: "Explain this page",
  });

  const explain = async ({ sourceIds, words }: { sourceIds: string[]; words: string }) => {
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
                title: getPastedTitle(question),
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

    setRefusal(
      outcome.status === "limitReached" ? { ...outcome, receivedAt: Date.now() } : outcome,
    );
  };

  const box = useToolBox({
    attach: TOOL_ATTACH_ACTIONS,
    language: locale,
    onFailed: () => setRefusal({ status: "failed" }),
    onSend: async (sent) => {
      setRefusal(null);
      await explain(sent);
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

      {refusal?.status === "limitReached" && <LimitLine limit={refusal} />}

      {refusal?.status === "failed" && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("We couldn't send your question. Try again.")}
        </p>
      )}
    </div>
  );
}
