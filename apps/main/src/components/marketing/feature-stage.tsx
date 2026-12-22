import { getStill } from "@/lib/public/examples/stills";
import { PLATES, type PlateName, getPlateCrop } from "@/lib/public/plate-stills";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { Fragment, type ReactNode } from "react";
import { Plate, Scene } from "./site-pieces";

export function stagePicture({ locale, name }: { locale: SupportedLocale; name: PlateName }) {
  const { laptop, screen } = PLATES[name];
  const picture = getStill({ crop: getPlateCrop(laptop), locale, screen })?.light;

  if (!picture) {
    throw new Error(`Missing stage picture for ${locale}/${screen}`);
  }

  const inset = 8;
  const height = picture.height / 2 + 2 * inset;

  return { height, inset, planRows: picture.planRows };
}

/**
 * A margin note: what to notice, joined by a hairline to its spot. `at` is how far down the stage
 * the spot sits (0 to 1); `x` how far across (0 the stage's left edge, 1 its right), which defaults
 * to the edge on the note's side, so the dot sits on the piece's edge.
 */
export type MarginNote = { at: number; side: "left" | "right"; text: string; x?: number };

/** A note's place, so the dot lands on its spot at any width. */
function noteStyle(note: MarginNote): CSSPropertiesWithVariables {
  return { "--at": String(note.at), "--x": String(note.x ?? (note.side === "left" ? 0 : 1)) };
}

const NO_NOTES: readonly MarginNote[] = [];

/**
 * The page's product at work under its box: eight columns in the middle (four when `solo`), with
 * the margin notes in the side columns on a laptop and as a list under it on smaller screens, in
 * the order the page gives them: a pair's first picture, then its second.
 */
export function Stage({
  children,
  notes = NO_NOTES,
  solo = false,
}: {
  children: ReactNode;
  notes?: readonly MarginNote[];
  solo?: boolean;
}) {
  return (
    <div className="st-grid st-stage-row">
      <div className="st-stage" data-solo={solo || undefined}>
        {children}

        {notes.map((note) => (
          <p className="st-mnote" data-side={note.side} key={note.text} style={noteStyle(note)}>
            <span>{note.text}</span>
          </p>
        ))}

        {notes.length > 0 && (
          <ul className="st-mnotes-list">
            {notes.map((note) => (
              <li key={note.text}>{note.text}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * Pieces side by side, each joined to the next by a hairline: what the learner did, then what they
 * got. With two, the stem from the box above comes down between them to meet that hairline.
 */
export function Pair({ children }: { children: readonly ReactNode[] }) {
  return (
    <div className="st-pair" data-three={children.length === 3 || undefined}>
      {children.map((piece, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- The pieces are fixed for the page; their order is their identity.
        <Fragment key={index}>
          {index > 0 && <i aria-hidden="true" />}
          {piece}
        </Fragment>
      ))}
    </div>
  );
}

/** An idea's scene: one real screen on five columns. */
export function IdeaPlate({ alt, name }: { alt: string; name: PlateName }) {
  return (
    <Scene>
      <Plate alt={alt} name={name} />
    </Scene>
  );
}
