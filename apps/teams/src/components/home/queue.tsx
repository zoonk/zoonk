"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { QueueContext } from "./queue-context";
import { type QueueItem } from "./queue-item";

/** Places for cards. Where more than these wait, the last is for the rest of them. */
const MOST_CARDS = 4;
const PICTURE_SIZE = 48;

type Settled = { item: QueueItem; words: string };

function SettledCover({
  onNext,
  settled: { item, words },
}: {
  onNext: () => void;
  settled: Settled;
}) {
  const t = useExtracted();

  return (
    <CoverFrame subject={item.subject} tag={<DoneMark />} title={words}>
      <EnterButton autoFocus onClick={onNext} size="lg">
        {t("Next")}
      </EnterButton>
    </CoverFrame>
  );
}

function Card({ item, onPick }: { item: QueueItem; onPick: () => void }) {
  const { art, ground, href, mark, picture, state, title } = item;

  return (
    <PictureCard
      art={art}
      ground={ground}
      open={href ? { href } : { onClick: onPick }}
      picture={picture}
      state={state}
      title={title}
    >
      {mark}
    </PictureCard>
  );
}

/** The rest of them in the last card, each small: a press puts them all on the page. */
function MoreCard({ items, onOpen }: { items: readonly QueueItem[]; onOpen: () => void }) {
  const t = useExtracted();

  return (
    <PictureCard
      art={
        <span
          className="flex size-full flex-wrap content-center items-center justify-center"
          style={{ gap: "8cqw" }}
        >
          {items.slice(0, MOST_CARDS).map(({ art, key, picture = null, state }) => (
            <span
              className="@container-size grid aspect-square place-items-center"
              key={key}
              style={{ width: "46cqw" }}
            >
              {art ?? (
                <LessonPicture
                  className="text-muted-foreground size-full"
                  drawn={state === "waiting"}
                  picture={picture}
                  size={PICTURE_SIZE}
                />
              )}
            </span>
          ))}
        </span>
      }
      open={{ onClick: onOpen }}
      title={t({
        description:
          "[more-things] Ends a short list of courses, tasks and questions: how many others there are, such as “2 more”.",
        id: "moreThings",
        message: "{count, number} more",
        values: { count: items.length },
      })}
    />
  );
}

/**
 * What waits for somebody: the first as the cover, the next ones as cards, or as rows on a phone. `finished` fills what
 * room is left. It stays on the page with nothing waiting too: the last thing somebody answers leaves the list as they
 * answer it, and its cover still says so until "Next".
 */
export function Queue({
  empty,
  finished,
  items,
}: {
  /** In its place once nothing waits. */
  empty?: React.ReactNode;
  finished: readonly QueueItem[];
  items: readonly QueueItem[];
}) {
  const top = useRef<HTMLDivElement>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const waiting = items.filter(({ key }) => key !== settled?.item.key);
  const cover = waiting.find(({ key }) => key === pickedKey) ?? waiting[0];
  const others = settled ? waiting : waiting.filter((item) => item !== cover);
  const isCut = !isOpen && others.length > MOST_CARDS;
  const shown = isCut ? others.slice(0, MOST_CARDS - 1) : others;
  const rest = isCut ? others.slice(MOST_CARDS - 1) : [];
  const places = shown.length + (isCut ? 1 : 0);
  const cards = [...shown, ...finished.slice(0, Math.max(0, MOST_CARDS - places))];

  // The first one that wasn't there takes the focus from the card that gave way to it.
  useEffect(() => {
    if (isOpen) {
      const all = top.current?.querySelectorAll<HTMLElement>(
        "[data-slot=picture-card] :is(a, button)",
      );

      all?.[MOST_CARDS - 1]?.focus();
    }
  }, [isOpen]);

  const settle = (words: string) => cover && setSettled({ item: cover, words });

  const pick = (key: string) => {
    setSettled(null);
    setPickedKey(key);
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: "center" });
  };

  const goOn = () => {
    setSettled(null);
    setPickedKey(null);
    top.current?.focus({ preventScroll: true });
  };

  if (!settled && !cover && cards.length === 0) {
    return empty;
  }

  return (
    <div className="outline-none" ref={top} tabIndex={-1}>
      <p className="sr-only" role="status">
        {settled?.words}
      </p>
      <CoverShelf>
        {settled && <SettledCover onNext={goOn} settled={settled} />}
        {!settled && cover && (
          <QueueContext value={settle}>
            <CoverFrame
              key={cover.key}
              line={cover.line}
              share={cover.share}
              subject={cover.subject}
              tag={cover.tag}
              title={cover.title}
            >
              {cover.actions}
            </CoverFrame>
          </QueueContext>
        )}
        {cards.length > 0 && (
          <PictureCards
            beside={cards.length + rest.length < MOST_CARDS ? cards.length : undefined}
            fill={isCut || cards.length === MOST_CARDS}
          >
            {cards.map((item) => (
              <Card item={item} key={item.key} onPick={() => pick(item.key)} />
            ))}
            {isCut && <MoreCard items={rest} onOpen={() => setIsOpen(true)} />}
          </PictureCards>
        )}
      </CoverShelf>
    </div>
  );
}
