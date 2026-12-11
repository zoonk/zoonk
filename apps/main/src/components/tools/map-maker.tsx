"use client";

import { useSignUpHref } from "@/components/learn/use-sign-up-href";
import { useRouter } from "@/i18n/navigation";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import {
  type MakeMindMapOutcome,
  makeMindMapAction,
  retryMindMapAction,
} from "@/lib/mind-maps/make-mind-map-action";
import { TOOL_ATTACH_ACTIONS } from "@/lib/tools/tool-attach-actions";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { Button } from "@zoonk/ui/components/button";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { TOOL_BAR_CLASS_NAMES, ToolBar } from "./tool-bar";
import { ToolNoteSlot } from "./tool-note-slot";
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

/** A cap stamped with when it arrived, so its dated line follows this device's clock. */
function stampRefusal(refusal: Refusal): Refusal {
  if (refusal.status !== "limitReached") {
    return refusal;
  }

  const arrived = { receivedAt: Date.now() };
  return { ...refusal, limit: { ...refusal.limit, ...arrived } };
}

const LINK_CLASS = "text-foreground font-medium underline underline-offset-4";

const limitNotice = createOnDemand(() => import("./tool-limit-notice"));

function RefusalLine({ refusal, standalone }: { refusal: Refusal; standalone: boolean }) {
  const t = useExtracted("mindMapMaker");
  const signUp = useSignUpHref();
  const limit = refusal.status === "limitReached" ? refusal.limit : null;
  const ToolLimitNotice = limitNotice.useModule({ enabled: limit !== null })?.ToolLimitNotice;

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

  if (limit) {
    return ToolLimitNotice ? (
      <ToolLimitNotice limit={{ kind: "maps", limit }} standalone={standalone} />
    ) : null;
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
  bar = false,
  defaultWords,
  id,
  note,
  standalone = false,
}: {
  /** Drawn as the public site's bar. */
  bar?: boolean;
  defaultWords?: string | null;
  id?: string;
  /** The page's line under the box, whose place a refusal takes. */
  note?: ReactNode;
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

      setRefusal(stampRefusal(outcome));
    },
  });

  return (
    <div className="flex w-full flex-col gap-3" data-slot="map-maker">
      <ToolBar bar={bar}>
        <ToolBox
          attachLabel={t("Add a file or a photo")}
          box={box}
          classNames={bar ? TOOL_BAR_CLASS_NAMES : undefined}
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
      </ToolBar>

      <ToolNoteSlot
        note={note}
        notices={<ToolAttachmentsSlot box={box} part="notices" standalone={standalone} />}
        refused={refusal && <RefusalLine refusal={refusal} standalone={standalone} />}
      />
    </div>
  );
}

/**
 * A failed map's way on: "Try again" sends the learner's own request again, its files included,
 * which the box can't hold. A file that's gone from their library leaves the box, its words in it,
 * to add the file again.
 */
export function MapRetry({ mapId, words }: { mapId: string; words: string | null }) {
  const t = useExtracted();
  const tMaker = useExtracted("mindMapMaker");
  const router = useRouter();
  const [pending, startRetry] = useTransition();
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [missing, setMissing] = useState(false);
  // A press whose answer never came keeps its key, so pressing again makes one request.
  const unanswered = useRef<string | null>(null);

  if (missing) {
    return (
      <>
        <p className="text-muted-foreground" role="alert">
          {tMaker(
            "The file this map came from isn't in your library anymore. Add it again to make the map.",
          )}
        </p>
        <MapMaker defaultWords={words} />
      </>
    );
  }

  const retry = () =>
    startRetry(async () => {
      setRefusal(null);
      const clientKey = unanswered.current ?? crypto.randomUUID();
      unanswered.current = clientKey;

      const outcome = await retryMindMapAction({ clientKey, id: mapId }).catch(
        (): MakeMindMapOutcome => ({ status: "failed" }),
      );

      if (outcome.status !== "failed") {
        unanswered.current = null;
      }

      if (outcome.status === "made") {
        router.push(`/mind-maps/${outcome.id}`);
        return;
      }

      if (outcome.status === "materialUnavailable") {
        setMissing(true);
        return;
      }

      setRefusal(stampRefusal(outcome));
    });

  return (
    <div className="flex flex-col items-start gap-3" data-slot="map-retry">
      <Button busy={pending} onClick={retry}>
        {t("Try again")}
      </Button>
      {refusal && <RefusalLine refusal={refusal} standalone={false} />}
    </div>
  );
}
