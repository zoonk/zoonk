import { type PieceName } from "@/lib/public/pieces";
import { Play, Scene, StillPoster } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { PlayablePiano } from "../playables/playable-piano";
import { PlayableTides } from "../playables/playable-tides";
import { Cast, Piece } from "../poster-art";
import { CenterIdea } from "./center-idea";

/** A piece of a real lesson right under the first words, with Zu looking at it from its edge. */
export function LessonScene() {
  return (
    <div className="st-wrap st-playable-stage" data-hero="">
      <Scene height={0} phone={0} width={1200}>
        <Cast at={[850, -166, 190, 6]} eager layer={2} name="zu-cheer" phone={[250, -92, 110, 6]} />
      </Scene>
      <PlayableTides />
    </div>
  );
}

/** Under the drawing of the lesson on holding a guitar, over the words that explain it. */
const HOLD_PICTURE_END = 315;

/** A piano to play on the page, between two screens of a lesson that hears the learner's own guitar. */
export async function InstrumentSection() {
  const t = await getExtracted("marketing");

  return (
    <CenterIdea
      headline={t.rich({
        description:
          "On the Hands-on practice page, over a lesson that hears the learner's own guitar through the microphone. <em> marks the part on its own line.",
        message: "Pick up your guitar. <em>The lesson hears you.</em>",
        values: { em },
      })}
      lead={t(
        "Play the note on the screen, and the next one comes up. It works with a piano, a violin, a trumpet or your voice too.",
      )}
      tone="sky"
    >
      <Scene height={820} phone={800} width={1440}>
        <Piece
          at={[60, 170, 330, -7]}
          cut={HOLD_PICTURE_END}
          name="lessonGuitarHold"
          phone={[-16, 300, 210, -6]}
        />
        <Piece
          alt={t(
            "A tune in a guitar lesson: the notes already played are checked off, and the next one shows where your finger goes.",
          )}
          at={[1050, 90, 330, 6]}
          name="lessonGuitar"
          phone={[170, 330, 230, 5]}
        />
        <Play
          at={[350, 70, 740, 0]}
          phone={[16, 40, 358, -1]}
          title={t({
            description: "Over piano keys the visitor can press.",
            message: "Turn C major into C minor.",
          })}
        >
          <PlayablePiano />
        </Play>
      </Scene>
    </CenterIdea>
  );
}

/** Where a drawing lies in its card on a laptop, and how a phone's smaller card moves it. */
const WIDE = { top: 158, width: 340 };
const FLAT = { top: 195, width: 340 };
const TALL = { top: 132, width: 290 };
const CARD = { phone: 350, wide: 387 };
const PHONE = { lift: 30, narrower: 20 };

type Subject = {
  line: string;
  name: string;
  piece: PieceName;
  place: { top: number; width: number };
  tone: Exclude<Tone, "paper">;
};

async function getSubjects(): Promise<readonly Subject[]> {
  const t = await getExtracted("marketing");

  return [
    {
      line: t("When a player is offside"),
      name: t({
        description:
          "A subject of a lesson: the sport with a goalkeeper. “Football” in most languages.",
        message: "Soccer",
      }),
      piece: "drawingOffside",
      place: WIDE,
      tone: "mint",
    },
    {
      line: t("How two sounds cancel out"),
      name: t({ description: "A school subject.", message: "Physics" }),
      piece: "drawingWaves",
      place: TALL,
      tone: "violet",
    },
    {
      line: t("Why far trees look smaller"),
      name: t({
        description: "The subject of a lesson: drawing things that look near or far.",
        message: "Perspective drawing",
      }),
      piece: "drawingPerspective",
      place: WIDE,
      tone: "sky",
    },
    {
      line: t("Why bread rises"),
      name: t({ description: "The subject of a lesson: making bread.", message: "Baking" }),
      piece: "drawingBread",
      place: FLAT,
      tone: "peach",
    },
    {
      line: t("What an average tells you"),
      name: t({ description: "A school subject.", message: "Math" }),
      piece: "drawingAverage",
      place: WIDE,
      tone: "blue",
    },
    {
      line: t("Why someone has to clean the drain"),
      name: t({
        description: "The subject of a lesson: what happens when nobody does their part.",
        message: "Living together",
      }),
      piece: "drawingDrain",
      place: WIDE,
      tone: "mint",
    },
    {
      line: t("How a key opens a lock"),
      name: t({
        description: "The subject of a lesson: how the things around us work.",
        message: "Everyday things",
      }),
      piece: "drawingLock",
      place: WIDE,
      tone: "violet",
    },
    {
      line: t("Why it’s night there and day here"),
      name: t({ description: "The subject of a lesson.", message: "Time zones" }),
      piece: "drawingTimeZones",
      place: TALL,
      tone: "sky",
    },
    {
      line: t("How a vaccine gets your body ready"),
      name: t({ description: "The subject of a lesson: the human body.", message: "Health" }),
      piece: "drawingVaccine",
      place: FLAT,
      tone: "peach",
    },
  ];
}

/** Real lessons' drawings, one a subject, so a visitor sees how far they go. */
export async function SubjectsWall() {
  const [t, subjects] = await Promise.all([getExtracted("marketing"), getSubjects()]);

  return (
    <Field aria-labelledby="subjects" tone="paper">
      <div className="st-wrap st-room">
        <Headline id="subjects">
          {t.rich({
            description:
              "On the Hands-on practice page, over drawings from lessons on many subjects, such as soccer and physics. <em> marks the part on its own line.",
            message: "From soccer <em>to physics.</em>",
            values: { em },
          })}
        </Headline>
        <p className="st-lead">
          {t({
            description:
              "On the Hands-on practice page, over drawings from lessons on many subjects. The learner presses and moves each one in its lesson.",
            message: "In a lesson, each idea has its own drawing for you to press and move.",
          })}
        </p>
        <ul className="st-wall st-subjects">
          {subjects.map(({ line, name, piece, place: { top, width }, tone }, index) => {
            const tilt = index % 2 === 0 ? -2 : 2;
            const phoneWidth = width - PHONE.narrower;

            return (
              <StillPoster key={name} name={name} note={line} tone={tone}>
                <Piece
                  at={[(CARD.wide - width) / 2, top, width, tilt]}
                  name={piece}
                  phone={[(CARD.phone - phoneWidth) / 2, top - PHONE.lift, phoneWidth, tilt]}
                />
              </StillPoster>
            );
          })}
        </ul>
      </div>
    </Field>
  );
}
