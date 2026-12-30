"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type OwnMindMapScreen } from "@zoonk/learn/mind-maps/own-mind-map-screen";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { ToolBox } from "@zoonk/learn/tools/tool-box";
import { useToolBox } from "@zoonk/learn/tools/use-tool-box";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { GUEST_ATTACH_ACTIONS } from "@zoonk/learner-web/lib/goals/guest-attach-actions";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import {
  type MakeMindMapOutcome,
  makeMindMapAction,
  retryMindMapAction,
} from "@zoonk/learner-web/lib/mind-maps/make-mind-map-action";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { type ReactNode, useRef, useState, useTransition } from "react";
import { TOOL_BAR_CLASS_NAMES, ToolBar } from "./tool-bar";
import { ToolNoteSlot } from "./tool-note-slot";
import { ToolAttachmentsSlot } from "./use-tool-attachments";

type Refusal = Exclude<MakeMindMapOutcome, { status: "made" | "materialUnavailable" }>;

type Ask = { clientKey: string; sourceIds: string[]; words: string };

/** An ask with no answer keeps its key, so sending it again makes one map. */
function useMapAnswer<T>() {
  const router = useRouter();
  const playMissionDone = usePlayMissionDone();
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const unansweredRef = useRef<T | null>(null);

  const answer = (outcome: MakeMindMapOutcome | typeof LEFT, missing: (ids: string[]) => void) => {
    if (outcome === LEFT) {
      return;
    }

    if (outcome.status !== "failed") {
      unansweredRef.current = null;
    }

    if (outcome.status === "made") {
      playMissionDone(outcome.onboardingMissions, () => router.push(`/mind-maps/${outcome.id}`));
    } else if (outcome.status === "materialUnavailable") {
      missing(outcome.sourceIds);
    } else {
      setRefusal(stampRefusal(outcome));
    }
  };

  return { answer, refusal, setRefusal, unansweredRef };
}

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

const LINK_CLASS = "text-foreground font-medium soft-link";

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

  return <ChangeSaveError>{t("We couldn’t start your map. Try again.")}</ChangeSaveError>;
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
  const { answer, refusal, setRefusal, unansweredRef } = useMapAnswer<Ask>();

  const box = useToolBox({
    attach: GUEST_ATTACH_ACTIONS,
    defaultValue: defaultWords ?? "",
    language: locale,
    onFailed: () => setRefusal({ status: "failed" }),
    onSend: async ({ sourceIds, words }) => {
      setRefusal(null);
      const sent = { sourceIds, words };

      const ask = isSameAsk(unansweredRef.current, sent)
        ? unansweredRef.current
        : { ...sent, clientKey: crypto.randomUUID() };

      unansweredRef.current = ask;
      const guest = await untilNavigation(ensureGuestSession()).catch(() => null);

      if (guest === LEFT) {
        return;
      }

      const outcome: MakeMindMapOutcome | typeof LEFT =
        guest?.status === "ready"
          ? await untilNavigation(
              noteAppWrite(
                makeMindMapAction({
                  clientKey: ask.clientKey,
                  language: locale,
                  sourceIds: sourceIds.length > 0 ? sourceIds : undefined,
                  words: words || undefined,
                }),
              ),
            ).catch((): MakeMindMapOutcome => ({ status: "failed" }))
          : { status: "failed" };

      answer(outcome, (ids) => box.markMissing(ids));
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
export function MapRetry({
  children,
  mapId,
  words,
}: React.ComponentProps<React.ComponentProps<typeof OwnMindMapScreen>["retry"]>) {
  const t = useExtracted();
  const tMaker = useExtracted("mindMapMaker");
  const { answer, refusal, setRefusal, unansweredRef } = useMapAnswer<string>();
  const [pending, startRetry] = useTransition();
  const [missing, setMissing] = useState(false);

  if (missing) {
    return children({
      action: null,
      result: (
        <>
          <p className="text-muted-foreground" role="alert">
            {tMaker(
              "The file this map came from isn’t in your library anymore. Add it again to make the map.",
            )}
          </p>
          <MapMaker defaultWords={words} />
        </>
      ),
    });
  }

  const retry = () =>
    startRetry(async () => {
      setRefusal(null);
      const clientKey = unansweredRef.current ?? crypto.randomUUID();
      unansweredRef.current = clientKey;

      const outcome = await untilNavigation(
        noteAppWrite(retryMindMapAction({ clientKey, id: mapId })),
      ).catch((): MakeMindMapOutcome => ({ status: "failed" }));

      answer(outcome, () => setMissing(true));
    });

  return children({
    action: (
      <EnterButton busy={pending} onClick={retry} size="lg">
        {t("Try again")}
      </EnterButton>
    ),
    result: refusal && <RefusalLine refusal={refusal} standalone={false} />,
  });
}
