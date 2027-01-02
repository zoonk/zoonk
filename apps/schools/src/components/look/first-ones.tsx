"use client";

import { ListRowButton, ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { useState } from "react";
import { MoreCard, useMoreWords } from "./more-card";

/** With the card that says how many more, whole rows of two, three, four or six. */
const MOST_CARDS = 11;
const MOST_ROWS = 5;

/** One over the limit is shown, since it fits where "1 more" would be. */
function useFirst(all: readonly React.ReactNode[], most: number) {
  const [showsAll, setShowsAll] = useState(false);
  const isCut = !showsAll && all.length > most + 1;

  return {
    left: isCut ? all.length - most : 0,
    showAll: () => setShowsAll(true),
    shown: isCut ? all.slice(0, most) : all,
  };
}

/** The first cards of a list that grows all year, and then how many more there are. */
export function FirstCards({
  cards,
  most = MOST_CARDS,
}: {
  /** Each with its key. */
  cards: readonly React.ReactNode[];
  most?: number;
}) {
  const sayMore = useMoreWords();
  const { left, showAll, shown } = useFirst(cards, most);

  return (
    <>
      {shown}
      {left > 0 && <MoreCard chevron={false} open={{ onClick: showAll }} title={sayMore(left)} />}
    </>
  );
}

/** The same for rows. */
export function FirstRows({
  most = MOST_ROWS,
  rows,
}: {
  most?: number;
  rows: readonly React.ReactNode[];
}) {
  const sayMore = useMoreWords();
  const { left, showAll, shown } = useFirst(rows, most);

  return (
    <>
      {shown}
      {left > 0 && (
        <ListRowButton chevron={false} onClick={showAll}>
          <ListRowContent>
            <ListRowTitle className="text-muted-foreground font-normal">
              {sayMore(left)}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      )}
    </>
  );
}
