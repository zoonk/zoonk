"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { Link, useRouter } from "@/i18n/navigation";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import { type MakeMindMapOutcome, makeMindMapAction } from "@/lib/mind-maps/make-mind-map-action";
import { TOOL_ATTACH_ACTIONS } from "@/lib/tools/tool-attach-actions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { ToolAttachmentsSlot } from "./use-tool-attachments";

type Refusal = Exclude<MakeMindMapOutcome, { status: "made" | "materialUnavailable" }>;

type Ask = { clientKey: string; sourceIds: string[]; words: string };

function isSameAsk(ask: Ask | null, { sourceIds, words }: Omit<Ask, "clientKey">): ask is Ask {
  return (
    ask !== null &&
    ask.words === words &&
    ask.sourceIds.length === sourceIds.length &&
    ask.sourceIds.every((id, index) => id === sourceIds[index])
  );
}

const LINK_CLASS = "text-foreground font-medium underline underline-offset-4";

function RefusalLine({ refusal }: { refusal: Refusal }) {
  const t = useExtracted("mindMapMaker");
  const signUp = useSignUpHref();

  if (refusal.status === "signUpRequired") {
    return (
      <p className="text-muted-foreground text-sm" role="alert">
        <a className={LINK_CLASS} href={signUp}>
          {t("Create a free account")}
        </a>{" "}
        {t({
          description:
            "After the link “Create a free account”, when a visitor without one asks for another new mind map.",
          message: "to make more maps.",
        })}
      </p>
    );
  }

  if (refusal.status === "limitReached") {
    const { limit } = refusal;
    const plus = "tier" in limit && limit.tier === "plus";

    return (
      <p className="text-muted-foreground text-sm" role="alert">
        {t("No more new mind maps for now.")}
        {!plus && (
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

  return (
    <p className="text-destructive-text text-sm" role="alert">
      {t("We couldn't start your map. Try again.")}
    </p>
  );
}

/**
 * The mind map maker: a topic, a question or notes typed after "A mind map of", or the learner's
 * own file or photo. Sending makes the visitor a guest, asks the API for the map and opens the
 * map's page, which shows the wait and then the map. `standalone` is a page outside the app, whose
 * material brings the app's catalog with it.
 */
export function MapMaker({
  defaultWords,
  id,
  standalone = false,
}: {
  defaultWords?: string | null;
  id?: string;
  standalone?: boolean;
}) {
  const t = useExtracted("mindMapMaker");
  const locale = useAppLocale();
  const router = useRouter();
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  // An ask whose answer never came keeps its key, so sending the same box again makes one map.
  const unanswered = useRef<Ask | null>(null);

  const box = useToolBox({
    attach: TOOL_ATTACH_ACTIONS,
    defaultValue: defaultWords ?? "",
    language: locale,
    onFailed: () => setRefusal({ status: "failed" }),
    onSend: async ({ sourceIds, words }) => {
      setRefusal(null);
      const sent = { sourceIds, words };

      const ask = isSameAsk(unanswered.current, sent)
        ? unanswered.current
        : { ...sent, clientKey: crypto.randomUUID() };

      unanswered.current = ask;
      const guest = await ensureGuestSession().catch(() => null);

      const outcome: MakeMindMapOutcome =
        guest?.status === "ready"
          ? await makeMindMapAction({
              clientKey: ask.clientKey,
              language: locale,
              sourceIds: sourceIds.length > 0 ? sourceIds : undefined,
              words: words || undefined,
            }).catch((): MakeMindMapOutcome => ({ status: "failed" }))
          : { status: "failed" };

      if (outcome.status !== "failed") {
        unanswered.current = null;
      }

      if (outcome.status === "made") {
        router.push(`/mind-maps/${outcome.id}`);
        return;
      }

      if (outcome.status === "materialUnavailable") {
        box.markMissing(outcome.sourceIds);
        return;
      }

      setRefusal(outcome);
    },
  });

  return (
    <div className="flex w-full flex-col gap-3" data-slot="map-maker">
      <ToolBox
        attachLabel={t("Add a file or a photo")}
        box={box}
        chips={<ToolAttachmentsSlot box={box} part="chips" standalone={standalone} />}
        example={t({
          description:
            "The example in the mind map maker's box, after “A mind map of”: a school topic.",
          message: "photosynthesis",
        })}
        id={id}
        label={t({
          description:
            "The mind map maker's box starts with these words; the visitor types a topic after them, as in “A mind map of photosynthesis”.",
          message: "A mind map of",
        })}
        submit={t({
          description: "The mind map maker's button, which makes the map from the box.",
          message: "Make my map",
        })}
      />

      <ToolAttachmentsSlot box={box} part="notices" standalone={standalone} />

      {refusal && <RefusalLine refusal={refusal} />}
    </div>
  );
}
