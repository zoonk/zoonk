"use client";

import { toInitials } from "@zoonk/ui/components/company-mark";
import { CutCards } from "./documents/cut-cards";
import { getPaper } from "./paper";
import { PrintArea } from "./print-area";
import { PrintNow } from "./print-now";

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
  language,
  onDone,
  school,
  title,
}: {
  cards: readonly CardToPrint[];
  /** What its words are in. */
  language: string;
  onDone: () => void;
  school: CardSchool;
  title: string;
}) {
  return (
    <div className="contents">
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
      <PrintNow onDone={onDone} />
    </div>
  );
}
