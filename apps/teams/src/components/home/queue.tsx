"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { QueueContext } from "./queue-context";
import { type QueueItem } from "./queue-item";

const MOST_CARDS = 4;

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
    <CoverFrame
      line={
        <span className="inline-flex">
          <DoneMark />
        </span>
      }
      subject={item.subject}
      title={words}
    >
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

/**
 * What waits for somebody: the first as the cover, the next ones as cards, or as rows on a phone. `finished` fills what
 * room is left.
 */
export function Queue({
  finished,
  items,
}: {
  finished: readonly QueueItem[];
  items: readonly QueueItem[];
}) {
  const t = useExtracted();
  const top = useRef<HTMLDivElement>(null);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const waiting = items.filter(({ key }) => key !== settled?.item.key);
  const cover = waiting.find(({ key }) => key === pickedKey) ?? waiting[0];
  const others = settled ? waiting : waiting.filter((item) => item !== cover);
  const shown = isOpen ? others : others.slice(0, MOST_CARDS);
  const more = others.length - shown.length;
  const cards = [...shown, ...finished.slice(0, Math.max(0, MOST_CARDS - shown.length))];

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
            beside={cards.length < MOST_CARDS ? cards.length : undefined}
            fill={cards.length === MOST_CARDS}
          >
            {cards.map((item) => (
              <Card item={item} key={item.key} onPick={() => pick(item.key)} />
            ))}
          </PictureCards>
        )}
        {more > 0 && (
          <Button className="self-start" onClick={() => setIsOpen(true)} variant="outline">
            {t({
              description: "[more-people] Ends a list of names that goes on.",
              id: "morePeople",
              message: "{count, number} more",
              values: { count: more },
            })}
          </Button>
        )}
      </CoverShelf>
    </div>
  );
}
