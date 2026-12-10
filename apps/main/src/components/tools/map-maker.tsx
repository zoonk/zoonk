"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { Link, useRouter } from "@/i18n/navigation";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import { type MakeMindMapOutcome, makeMindMapAction } from "@/lib/mind-maps/make-mind-map-action";
import { TOOL_ATTACH_ACTIONS } from "@/lib/tools/tool-attach-actions";
import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ToolBox, useToolBoxField } from "@zoonk/learn/tools/tool-box";
import { useToolMaterial } from "@zoonk/learn/tools/use-tool-material";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ToolAttachmentsSlot } from "./use-tool-attachments";

/** What the API takes in one request's words; longer notes go in as a file or pasted text. */
const MAX_MAP_WORDS = 2000;

type Refusal = Exclude<MakeMindMapOutcome, { status: "made" | "materialUnavailable" }>;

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
 * map's page, which shows the wait and then the map. `standalone` is a page outside the app, which
 * brings the attach panel's catalog with it.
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
  const material = useToolMaterial(TOOL_ATTACH_ACTIONS.readStatus);
  const [sending, startSending] = useTransition();
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const hasMaterial = material.sourceIds.length > 0;

  const make = (words: string) =>
    startSending(async () => {
      setRefusal(null);
      const guest = await ensureGuestSession().catch(() => null);

      const outcome: MakeMindMapOutcome =
        guest?.status === "ready"
          ? await makeMindMapAction({
              clientKey: crypto.randomUUID(),
              language: locale,
              sourceIds: hasMaterial ? material.sourceIds : undefined,
              words: words || undefined,
            }).catch((): MakeMindMapOutcome => ({ status: "failed" }))
          : { status: "failed" };

      if (outcome.status === "made") {
        router.push(`/mind-maps/${outcome.id}`);
        return;
      }

      if (outcome.status === "materialUnavailable") {
        material.markMissing(outcome.sourceIds);
        return;
      }

      setRefusal(outcome);
    });

  const field = useToolBoxField({
    canSendEmpty: hasMaterial,
    defaultValue: defaultWords ?? "",
    onSend: make,
  });

  return (
    <div className="flex w-full flex-col gap-3" data-slot="map-maker">
      <ToolBox
        attach={
          material.attached.length >= MAX_GOAL_SOURCES
            ? undefined
            : {
                expanded: material.open,
                label: t("Add a file or a photo"),
                onPress: () => material.setOpen((open) => !open),
              }
        }
        busy={sending}
        defaultValue={defaultWords ?? undefined}
        example={t({
          description:
            "The example in the mind map maker's box, after “A mind map of”: a school topic.",
          message: "photosynthesis",
        })}
        field={field}
        id={id}
        label={t({
          description:
            "The mind map maker's box starts with these words; the visitor types a topic after them, as in “A mind map of photosynthesis”.",
          message: "A mind map of",
        })}
        maxLength={MAX_MAP_WORDS}
        submit={t({
          description: "The mind map maker's button, which makes the map from the box.",
          message: "Make my map",
        })}
      />

      <ToolAttachmentsSlot language={locale} material={material} standalone={standalone} />

      {refusal && <RefusalLine refusal={refusal} />}
    </div>
  );
}
