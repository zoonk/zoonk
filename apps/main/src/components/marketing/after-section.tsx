import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { type PieceName } from "@/lib/public/pieces";
import {
  BacklogPaper,
  FadingPaper,
  MissedPaper,
  NightPaper,
} from "@zoonk/learn/how-it-works/papers";
import { WordReturns } from "@zoonk/learn/how-it-works/words-picture";
import { PaperSheet, type Placed, PosterWall, placeStyle } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { Piece, Poster } from "./poster-art";
import { getUsualWords } from "./usual-words";

const AFTER_TITLE_ID = "after-title";

type AfterPoster = {
  feature: FeatureSlug;
  paper: { drawing: ReactNode } & Placed;
  /** What lies on the paper: one of our screens, or a drawing of what it does. */
  piece: Placed & ({ drawing: ReactNode } | { name: PieceName });
  title: ReactNode;
  tone: Exclude<Tone, "paper">;
};

async function getAfterPosters() {
  const usual = await getUsualWords();

  return {
    ask: {
      feature: "personal-tutor",
      paper: { at: [-30, 268, 270, 6], drawing: <NightPaper />, phone: [-20, 224, 230, 6] },
      piece: { at: [92, 348, 276, -3], name: "tutorMolecule", phone: [86, 292, 244, -3] },
      title: usual.ask,
      tone: "mint",
    },
    mistakes: {
      feature: "mistake-review",
      paper: { at: [-30, 262, 270, -7], drawing: <MissedPaper />, phone: [-20, 220, 230, -7] },
      piece: { at: [96, 300, 272, 3], name: "notebook", phone: [90, 244, 240, 3] },
      title: usual.mistakes,
      tone: "violet",
    },
    place: {
      feature: "study-plan",
      paper: { at: [-30, 262, 270, -6], drawing: <BacklogPaper />, phone: [-20, 220, 230, -6] },
      piece: { at: [96, 322, 272, 3], name: "planPath", phone: [90, 268, 240, 3] },
      title: usual.place,
      tone: "sky",
    },
    words: {
      feature: "spaced-review",
      paper: { at: [-30, 262, 270, -7], drawing: <FadingPaper />, phone: [-20, 220, 230, -7] },
      piece: {
        at: [64, 372, 300, 3],
        drawing: <WordReturns className="p-[5%]" />,
        phone: [60, 318, 264, 3],
      },
      title: usual.words,
      tone: "violet",
    },
  } satisfies Record<string, AfterPoster>;
}

function AfterPiece(piece: AfterPoster["piece"]) {
  return "name" in piece ? (
    <Piece layer={3} {...piece} />
  ) : (
    <div aria-hidden="true" className="st-piece" style={placeStyle({ ...piece, layer: 3 })}>
      {piece.drawing}
    </div>
  );
}

/**
 * What a plan does once the lesson is over, which nobody sees on a first visit: each card lays our
 * screen on how it usually goes.
 */
export async function AfterSection({
  returning = "mistakes",
}: {
  /** What comes back on other days: a language's words, or the questions a learner missed. */
  returning?: "mistakes" | "words";
}) {
  const [t, posters] = await Promise.all([getExtracted("marketing"), getAfterPosters()]);

  return (
    <Field aria-labelledby={AFTER_TITLE_ID} tone="paper">
      <div className="st-wrap st-room">
        <Headline className="st-wall-title" id={AFTER_TITLE_ID}>
          {t.rich({
            description:
              "Over what happens on the days after a lesson: mistakes come back, a tutor answers, the learner's place is saved. <em> marks the part on its own line.",
            message: "And after <em>the lesson?</em>",
            values: { em },
          })}
        </Headline>
        <PosterWall>
          {[posters[returning], posters.ask, posters.place].map(
            ({ feature, paper: { drawing, ...paper }, piece, title, tone }) => (
              <Poster
                height={640}
                href={getFeatureHref(feature)}
                key={feature}
                room={[230, 200]}
                span={4}
                title={title}
                tone={tone}
                width={387}
              >
                <PaperSheet {...paper}>{drawing}</PaperSheet>
                <AfterPiece {...piece} />
              </Poster>
            ),
          )}
        </PosterWall>
      </div>
    </Field>
  );
}
