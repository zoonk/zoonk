import { readCardIn } from "./card-in";
import { listAsks } from "./list-asks";
import { type LawCard } from "./requirement-contract";
import { type LawReader, holdsFor } from "./where";

/**
 * The lines of a law somebody was taught, in one place and as one of its groups, for what's printed about them.
 * `lessons`: they finished a course on a screen, which has every line a lesson teaches, whoever it's for. `class`:
 * somebody taught them in a room, so only what the law surely asks of them there: a line with a condition of its own
 * may not have been said.
 */
export function listTaught(
  law: LawCard,
  { how, reader }: { how: { class: boolean; lessons: boolean }; reader: LawReader },
): LawCard["asks"] {
  const card = readCardIn(law, reader.place);

  return listAsks(card, reader).filter((ask) => {
    const isSure = holdsFor(ask, reader) === "yes";

    return (how.lessons && ask.by === "lesson") || (how.class && ask.by !== "company" && isSure);
  });
}
