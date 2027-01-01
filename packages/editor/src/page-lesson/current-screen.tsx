"use client";

import { useState } from "react";
import { LinkButton, LinkDrawer } from "./link-drawer";
import { ScreenEditor } from "./screen-editor";
import { ScreenMenu } from "./screen-menu";
import { type MakerState } from "./use-maker";
import { useTell } from "./use-problems";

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
  const link = screen && "link" in screen ? screen.link : null;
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
              onAlt={(alt) =>
                editScreen(screen.id, (now) => (now.type === "picture" ? { ...now, alt } : now))
              }
              onEarlier={index > 0 ? () => moves.move(screen.id, -1) : undefined}
              onLater={isLater ? () => moves.move(screen.id, 1) : undefined}
              // The last screen opens what the lesson leads to.
              onLink={"link" in screen && (isLater || link) ? () => setIsLinking(true) : undefined}
              onRemove={() => moves.remove(screen.id)}
              onReplace={(more) => files.take(more, { place: screen.id })}
              screen={screen}
            />
          }
          written={written}
        />
        {link && <LinkButton link={link} onOpen={() => setIsLinking(true)} tell={tell} />}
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
