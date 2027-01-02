"use client";

import { type PracticeEnd, type SeenPractice } from "@zoonk/core/practice/see-practice";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { TheirWords, YourWords } from "./practice-parts";

export function useWholeTalkWords(isCall: boolean): string {
  const t = useExtracted();

  return isCall
    ? t({ description: "Opens every line of a practice by phone.", message: "The whole call" })
    : t({ description: "Opens every line of a practice.", message: "The whole chat" });
}

function WhatTheyHid({ hid, name }: { hid: NonNullable<PracticeEnd["hid"]>; name: string }) {
  const t = useExtracted();

  return (
    <section className="bg-muted mt-4 flex flex-col gap-1 rounded-2xl px-5 py-4">
      <h2 className="text-muted-foreground text-sm">
        {hid.isPartSaid
          ? t({
              description:
                "Title over the whole reason behind a conversation, after a practice ends. The other person said only part of it.",
              message: "The whole story",
            })
          : t({
              description:
                "Title over a secret, after a practice ends. {name} is the invented person somebody practices with, such as Diane.",
              message: "What {name} didn’t tell you",
              values: { name },
            })}
      </h2>
      <p>{hid.words}</p>
    </section>
  );
}

/** Every line, with a word on the one where it turned and, once it went well, what they never said. */
export function WholeTalk({
  drop,
  end: { hid, review },
  onClose,
  practice: { channel, lines, person },
}: {
  /** "I didn't say that", beside each of their lines. */
  drop: { isBusy: boolean; onDrop: (position: number) => void };
  end: PracticeEnd;
  onClose: () => void;
  practice: SeenPractice;
}) {
  const t = useExtracted();
  const isCall = channel === "phone";
  const title = useWholeTalkWords(isCall);

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-2.5 pt-2">
          {lines.map(({ isDropped, position, side, words }) =>
            side === "person" ? (
              <div className="flex flex-col items-end gap-1" key={position}>
                <YourWords className={cn(isDropped && "line-through opacity-60")}>
                  {words || "…"}
                </YourWords>
                {position === review?.moment && review.note && (
                  <p className="text-muted-foreground max-w-[80%] text-end text-sm text-pretty">
                    {review.note}
                  </p>
                )}
                {/* What somebody typed was never heard wrong. */}
                {isCall && !isDropped && (
                  <Button
                    disabled={drop.isBusy}
                    onClick={() => drop.onDrop(position)}
                    size="xs"
                    variant="ghost"
                  >
                    {t({
                      description: "A button. Takes out a line of a practice that was heard wrong.",
                      message: "I didn’t say that",
                    })}
                  </Button>
                )}
              </div>
            ) : (
              <TheirWords key={position} words={words} />
            ),
          )}
          {hid && <WhatTheyHid hid={hid} name={getFirstName(person.name)} />}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
