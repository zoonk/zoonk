"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { coverSize, coverSquare } from "@zoonk/learn/_components/cover-size";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { FACE_SHARE } from "./item-parts";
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

/** The picture's room is a container of its own, 6rem on a card and 2.75 in a phone's row, so it says which one it is. */
const REST_ROOM: CSSPropertiesWithVariables = {
  "--cover-room": "clamp(0rem, (100cqw - 4rem) * 9999, 1rem)",
};

/** Overlapped as a team's faces are, so three of them fit where a phone's row has one picture. */
const REST = { phone: 1.15, wide: 4 };
const REST_SIZE = coverSquare(REST);
const REST_OVERLAP = `calc(${coverSize(REST)} * -0.3)`;
const MOST_REST = 3;

/** One of them on a small ground of its own: a sticker keeps clear of its edge, and a face fills it. */
function RestPicture({
  isFirst,
  item: { art, picture = null, state },
}: {
  isFirst: boolean;
  item: QueueItem;
}) {
  return (
    <span
      className="bg-surface-3 ring-background @container-size relative grid shrink-0 place-items-center overflow-hidden rounded-full ring-2"
      style={{ ...REST_SIZE, marginInlineStart: isFirst ? undefined : REST_OVERLAP }}
    >
      {art ? (
        // A face is drawn for a card's picture, which leaves room around it.
        <span className="grid size-full place-items-center" style={{ scale: 1 / FACE_SHARE }}>
          {art}
        </span>
      ) : (
        <LessonPicture
          // A mark has a least size, so it takes the whole circle and sits in its middle.
          className={cn("text-muted-foreground", picture ? "size-[68%]" : "size-full")}
          drawn={state === "waiting"}
          picture={picture}
          size={PICTURE_SIZE}
        />
      )}
    </span>
  );
}

/** The rest of them in the last card: a press puts them all on the page. */
function MoreCard({ items, onOpen }: { items: readonly QueueItem[]; onOpen: () => void }) {
  const t = useExtracted();

  return (
    <PictureCard
      art={
        // Wider than a picture, so it runs over both of its sides and stays over its words.
        <span className="flex w-full min-w-0 justify-center" style={REST_ROOM}>
          {items.slice(0, MOST_REST).map((item, index) => (
            <RestPicture isFirst={index === 0} item={item} key={item.key} />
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
            fill={isCut || cards.length === 1 || cards.length === MOST_CARDS}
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
