"use client";

import { useState } from "react";
import { LinkButton, LinkDrawer } from "./link-drawer";
import { ScreenEditor } from "./screen-editor";
import { ScreenMenu } from "./screen-menu";
import { type MakerState } from "./use-maker";
import { useTell } from "./use-problems";
import { VideoButton, VideoDrawer } from "./video-drawer";

/** The screen someone is on, as people will see it, each part written in place. */
export function CurrentScreen({ maker, onEnter }: { maker: MakerState; onEnter: () => void }) {
  const {
    files,
    moves,
    pictures,
    place: { index },
    publish: { isAsked, problems },
    screen,
    written,
  } = maker;

  const { draft, editScreen } = written;
  const [isLinking, setIsLinking] = useState(false);
  const [isPickingVideo, setIsPickingVideo] = useState(false);
  const link = screen && "link" in screen ? screen.link : null;
  const video = screen?.type === "picture" ? screen.video : null;
  const tell = useTell({ asked: isAsked, problems, screenId: screen?.id ?? null });
  const isLater = index < draft.screens.length - 1;

  return (
    screen && (
      <>
        <ScreenEditor
          onCropClip={(crop) => files.cropClip(screen.id, crop)}
          onEnter={onEnter}
          onFiles={(more) => files.take(more, { place: screen.id })}
          onOptionFiles={(optionId, more) => files.take(more, { place: optionId })}
          pictures={pictures}
          screen={screen}
          tell={tell}
          tools={
            <ScreenMenu
              hasPicture={
                screen.type === "picture" &&
                pictures.at(screen.id, screen.pictureId).picture !== null
              }
              language={draft.language}
              onAlt={(alt) =>
                editScreen(screen.id, (now) => (now.type === "picture" ? { ...now, alt } : now))
              }
              onEarlier={index > 0 ? () => moves.move(screen.id, -1) : undefined}
              onLater={isLater ? () => moves.move(screen.id, 1) : undefined}
              // The last screen opens what the lesson leads to.
              onLink={"link" in screen && (isLater || link) ? () => setIsLinking(true) : undefined}
              onRemove={() => moves.remove(screen.id)}
              onRename={(name) =>
                editScreen(screen.id, (now) =>
                  "question" in now ? now : { ...now, name: name.trim() || undefined },
                )
              }
              onReplace={(more) => files.take(more, { place: screen.id })}
              onVideo={() => setIsPickingVideo(true)}
              screen={screen}
            />
          }
          written={written}
        />
        {video && <VideoButton onOpen={() => setIsPickingVideo(true)} tell={tell} video={video} />}
        {link && <LinkButton link={link} onOpen={() => setIsLinking(true)} tell={tell} />}
        {isPickingVideo && (
          <VideoDrawer
            onClose={() => setIsPickingVideo(false)}
            onSave={(next) =>
              editScreen(screen.id, (now) =>
                now.type === "picture" ? { ...now, video: next } : now,
              )
            }
            video={video}
          />
        )}
        {isLinking && (
          <LinkDrawer
            link={link}
            onClose={() => setIsLinking(false)}
            onSave={(next) =>
              editScreen(screen.id, (now) => ("link" in now ? { ...now, link: next } : now))
            }
          />
        )}
      </>
    )
  );
}
