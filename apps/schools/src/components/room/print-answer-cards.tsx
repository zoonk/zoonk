"use client";

import { type RoomStudent } from "@/lib/room/room-run";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CARD_COUNT, drawCard } from "@zoonk/paper-scan/draw-card";
import { AnswerCards } from "@zoonk/print/documents/answer-cards";
import { getPaper } from "@zoonk/print/paper";
import { PrintArea } from "@zoonk/print/print-area";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";

/** As large as the paper takes: a phone reads it from the last row. */
const CARD_MM = 190;

function PrintNow({ onDone }: { onDone: () => void }) {
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    const done = () => onDoneRef.current();
    globalThis.addEventListener("afterprint", done, { once: true });
    globalThis.print();
    return () => globalThis.removeEventListener("afterprint", done);
  }, []);

  return null;
}

/** Opens the print window on the class's answer cards, one a page. They last the whole year. */
export function PrintAnswerCards({
  className,
  place,
  students,
}: {
  className: string;
  place: string;
  students: readonly RoomStudent[];
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const [isPrinting, setIsPrinting] = useState(false);
  const title = t("Answer cards for {name}", { name: className });

  const cards = students.flatMap(({ enrollmentId, name, number }) =>
    number !== null && number <= CARD_COUNT
      ? [
          {
            drawing: drawCard({ number, side: CARD_MM }),
            id: enrollmentId,
            name: name.short,
            note: `${number} · ${className}`,
          },
        ]
      : [],
  );

  return (
    <>
      <Button
        disabled={cards.length === 0}
        onClick={() => setIsPrinting(true)}
        size="lg"
        variant="outline"
      >
        <PrinterIcon aria-hidden="true" data-icon="inline-start" />
        {t({
          description: "[button] Prints the paper cards a class holds up to answer questions.",
          message: "Print answer cards",
        })}
      </Button>
      {isPrinting && (
        <>
          <PrintArea>
            <AnswerCards
              cards={cards}
              id="answer-cards"
              lang={language}
              paper={getPaper(place)}
              title={title}
            />
          </PrintArea>
          <PrintNow onDone={() => setIsPrinting(false)} />
        </>
      )}
    </>
  );
}
