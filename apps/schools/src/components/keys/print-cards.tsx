"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CutCards } from "@zoonk/print/documents/cut-cards";
import { getPaper } from "@zoonk/print/paper";
import { PrintArea } from "@zoonk/print/print-area";
import { toInitials } from "@zoonk/ui/components/company-mark";
import { useEffect, useRef } from "react";

export type CardSchool = {
  color: string | null;
  crestUrl: string | null;
  name: string;
  place: string;
};

export type CardToPrint = React.ComponentProps<typeof CutCards>["cards"][number];

const LETTERS_IN_CREST = 2;

/** Opens the print window on these cards once their pictures are here, and says when it closed. Drawn once for each time. */
export function PrintCards({
  cards,
  onDone,
  school,
  title,
}: {
  cards: readonly CardToPrint[];
  onDone: () => void;
  school: CardSchool;
  title: string;
}) {
  const language = useAppLocale();
  const ref = useRef<HTMLDivElement>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    const closed = new AbortController();
    const pictures = [...(ref.current?.querySelectorAll("img") ?? [])];

    // A crest that doesn't load leaves its room empty, and the cards print without it.
    void Promise.allSettled(pictures.map((picture) => picture.decode())).then(() => {
      if (!closed.signal.aborted) {
        globalThis.addEventListener("afterprint", () => onDoneRef.current(), {
          once: true,
          signal: closed.signal,
        });

        globalThis.print();
      }
    });

    return () => closed.abort();
  }, []);

  return (
    <div className="contents" ref={ref}>
      <PrintArea>
        <CutCards
          cards={cards}
          id="cards"
          lang={language}
          paper={getPaper(school.place)}
          school={{
            color: school.color,
            crest: school.crestUrl ?? undefined,
            initials: toInitials(school.name, LETTERS_IN_CREST),
            name: school.name,
          }}
          title={title}
        />
      </PrintArea>
    </div>
  );
}
