"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import { usePoll } from "../_utils/use-poll";
import { GenerationFailureNotice } from "../generation/generation-failure-notice";
import { LearnPageBar } from "../shell/learn-bar";
import { MindMapOutline } from "./mind-map-outline";
import { MindMapShareSheet } from "./mind-map-share-sheet";
import { MindMapViewer } from "./mind-map-viewer";
import { DeleteDialog, MapActions, MapMenu, useShare } from "./own-map-controls";
import { GuestKeep, MapProgress, PictureSlot } from "./own-map-parts";
import { NotDrawn, StopScreen } from "./own-map-stops";
import { type OwnMindMapActions, type OwnMindMapLinks } from "./own-mind-map-actions";

const READ_AGAIN_MS = 2500;

/** A map still on its way is asked about again until it settles; the page then stops asking. */
function useOwnMindMap({
  initial,
  read,
}: {
  initial: OwnMindMapView;
  read: OwnMindMapActions["read"];
}) {
  const [map, setMap] = useState(initial);
  const waiting = map.status === "reading" || map.status === "drawing";

  const poll = usePoll({
    active: waiting,
    intervalMs: READ_AGAIN_MS,
    onPoll: async (signal) => {
      const next = await read(map.id);

      if (!next) {
        throw new Error("The map couldn't be read");
      }

      if (!signal.aborted) {
        setMap(next);
      }
    },
    startNow: false,
  });

  const reconnect = poll.status === "failed" || poll.status === "timedOut" ? poll.restart : null;
  return { map, reconnect, setMap };
}

/** The map as text: while it's made, where its picture failed its check, or when asked for. */
function MapText({ asText, map }: { asText: boolean; map: OwnMindMapView }) {
  const t = useExtracted();
  const ready = map.status === "ready";

  if (!map.outline || (ready && map.image && !asText)) {
    return null;
  }

  return (
    <>
      {ready && !map.image && (
        <p className="text-muted-foreground text-sm">
          {t("Its picture had mistakes, so here’s the mind map as text.")}
        </p>
      )}
      <MindMapOutline outline={map.outline} />
    </>
  );
}

function MapBody({
  goalBox: GoalBox,
  guest,
  links,
  map,
  reconnect,
  share,
}: {
  goalBox: React.ComponentType<{ title: string }>;
  guest: boolean;
  links: OwnMindMapLinks;
  map: OwnMindMapView;
  reconnect: (() => void) | null;
  share: ReturnType<typeof useShare>;
}) {
  const t = useExtracted();
  const [viewing, setViewing] = useState(false);
  const [asText, setAsText] = useState(false);
  const title = map.title ?? map.outline?.title ?? map.words ?? t("Your mind map");
  const ready = map.status === "ready";

  return (
    <>
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{title}</DetailTitle>
        </DetailHeroText>
      </DetailHero>

      {/* The map is the page's one thing: on a wide screen it takes the room a shared map's page gives it. */}
      <DetailContent className="max-w-3xl">
        {reconnect ? (
          <GenerationFailureNotice failure="connection" retry={reconnect} />
        ) : (
          <>
            {!ready && <MapProgress map={map} />}
            <PictureSlot map={map} onOpen={() => setViewing(true)} title={title} />
          </>
        )}

        {ready && (
          <MapActions
            asText={asText}
            map={map}
            onAsText={() => setAsText((shown) => !shown)}
            onShare={() => void share.start()}
            sharing={share.pending && !share.open}
            title={title}
          />
        )}

        {ready && guest && <GuestKeep signUp={links.signUp} />}

        <MapText asText={asText} map={map} />

        {ready && <GoalBox title={title} />}
      </DetailContent>

      {map.image && (
        <MindMapViewer
          image={map.image}
          onOpenChange={setViewing}
          open={viewing}
          outline={map.outline}
          title={title}
        />
      )}

      <MindMapShareSheet
        image={map.image}
        onOpenChange={share.setOpen}
        onStop={() => void share.stop()}
        open={share.open}
        page={share.sharedPage}
        stopping={share.pending}
        title={title}
      />
    </>
  );
}

/**
 * A learner's own map at one address: the wait (where it is, the picture's square held, the outline
 * as soon as it's written), then the map with what to do with it. A map that couldn't be made says
 * so in one line, with the way to send the learner's request again.
 */
export function OwnMindMapScreen({
  actions,
  goalBox,
  guest,
  initial,
  links,
  maker: Maker,
  onDeleted,
  retry: Retry,
}: {
  actions: OwnMindMapActions;
  /** The goal box under a finished map, its words already about the map's title. */
  goalBox: React.ComponentType<{ title: string }>;
  guest: boolean;
  initial: OwnMindMapView;
  links: OwnMindMapLinks;
  /** The map maker's box, empty, for a request that can't become a map. */
  maker: React.ComponentType;
  onDeleted: () => void;
  /** Sends a failed map's request again as the learner sent it, words and files. */
  retry: React.ComponentType<{
    /** Draws the screen: the way to send it again in its bar, what came of that under the title. */
    children: (parts: { action: React.ReactNode; result: React.ReactNode }) => React.ReactNode;
    mapId: string;
    words: string | null;
  }>;
}) {
  const t = useExtracted();
  const { map, reconnect, setMap } = useOwnMindMap({ initial, read: actions.read });
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const share = useShare({
    actions,
    links,
    map,
    onShared: (shared) => setMap({ ...map, shareCode: shared?.shareCode ?? null }),
  });

  const remove = async () => {
    setDeleting(true);
    const removed = await actions.remove(map.id);
    setDeleting(false);

    if (!removed) {
      showErrorToast(t("We couldn’t delete this map. Try again."));
      return;
    }

    setConfirming(false);
    onDeleted();
  };

  const listed = map.status !== "refused" && map.status !== "notDrawn";

  const layout = ({ action, page }: { action?: React.ReactNode; page: React.ReactNode }) => (
    <DetailLayout
      bar={
        <LearnPageBar back={{ href: links.list, label: t("Mind maps") }}>
          {listed && (
            <MapMenu
              onDelete={() => setConfirming(true)}
              onStopSharing={map.shareCode ? () => void share.stop() : undefined}
            />
          )}
        </LearnPageBar>
      }
      bottomBar={
        action && (
          <BottomBar>
            <BottomBarActions>{action}</BottomBarActions>
          </BottomBar>
        )
      }
      data-slot="own-mind-map"
    >
      {page}

      <DeleteDialog
        onConfirm={() => void remove()}
        onOpenChange={setConfirming}
        open={confirming}
        pending={deleting}
        privateMap={map.visibility === "private"}
      />
    </DetailLayout>
  );

  if (map.status === "failed") {
    return (
      <Retry mapId={map.id} words={map.words}>
        {({ action, result }) =>
          layout({
            action,
            page: (
              <StopScreen title={t("We couldn’t make this map")}>
                <p className="text-muted-foreground">
                  {t("Something went wrong on our side. Try again.")}
                </p>
                {result}
              </StopScreen>
            ),
          })
        }
      </Retry>
    );
  }

  return layout({
    page: (
      <>
        {(map.status === "reading" || map.status === "drawing" || map.status === "ready") && (
          <MapBody
            goalBox={goalBox}
            guest={guest}
            links={links}
            map={map}
            reconnect={reconnect}
            share={share}
          />
        )}

        {map.status === "notDrawn" && <NotDrawn guest={guest} links={links} map={map} />}

        {map.status === "refused" && (
          <StopScreen title={t("We can’t make a map of that")}>
            <p className="text-muted-foreground">{t("Try another topic.")}</p>
            <Maker />
          </StopScreen>
        )}
      </>
    ),
  });
}
