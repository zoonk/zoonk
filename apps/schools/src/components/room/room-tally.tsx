"use client";

import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** Each question a room was asked, with how much of it got it. It names nobody. */
export function RoomTally({
  questions,
}: {
  questions: readonly { id: string; language?: string; of: number; right: number; text: string }[];
}) {
  const t = useExtracted();

  return (
    <ol className="flex flex-col gap-5">
      {questions.map(({ id, language, of, right, text }) => (
        <li className="flex flex-col gap-2" key={id}>
          <span className="text-base leading-snug" lang={language}>
            <ItemLine locale={language} text={text} />
          </span>
          {/* Asked out loud, with nobody's hands counted, there's nothing to say of it. */}
          {of > 0 && (
            <span className="flex items-center gap-3">
              <Meter className="h-2 flex-1">
                <MeterFill className="bg-success" share={right / of} />
              </Meter>
              <span className="text-sm font-medium tabular-nums">
                {t({
                  description: "How many students got a question right, of how many answered.",
                  message: "{got, number} of {of, number}",
                  values: { got: right, of },
                })}
              </span>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}
