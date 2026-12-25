import { type PieceName } from "@/lib/public/pieces";
import { Play, Scene, StillPoster } from "@zoonk/ui/components/poster";
import { Field, Headline, type Tone, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { PlayableCurve } from "../playables/playable-curve";
import { PlayablePiano } from "../playables/playable-piano";
import { Cast, Piece } from "../poster-art";
import { CenterIdea } from "./center-idea";

/** A piano to play right under the first words, between two other tools. */
export async function InstrumentScene() {
  const t = await getExtracted("marketing");

  return (
    <Scene height={704} phone={716} width={1440}>
      <Piece
        alt={t("Brazil selected on a map of the Americas.")}
        at={[40, 190, 330, -8]}
        eager
        name="lessonMap"
        phone={[-24, 322, 210, -7]}
      />
      <Piece
        alt={t("An experiment with the fan off and two rods held close to strips of paper.")}
        at={[1070, 160, 330, 8]}
        eager
        name="lessonRods"
        phone={[206, 330, 210, 7]}
      />
      <Cast at={[610, 4, 210, 0]} layer={2} name="zu-cheer" phone={[232, -4, 124, 6]} />
      <Play
        at={[350, 152, 740, 0]}
        phone={[16, 96, 358, -1]}
        title={t({
          description: "Over piano keys the visitor can press.",
          message: "Turn C major into C minor.",
        })}
      >
        <PlayablePiano />
      </Play>
    </Scene>
  );
}

/** Models the learner changes to see what follows; the curve in the middle works on the page too. */
export async function SimulationsSection() {
  const t = await getExtracted("marketing");

  return (
    <CenterIdea
      headline={t.rich({
        description:
          "On the Hands-on practice page, over simulations: the learner changes one value and sees the result. <em> marks the part on its own line.",
        message: "Change one thing. <em>See what happens.</em>",
        values: { em },
      })}
      lead={t({
        description:
          "On the Hands-on practice page, over a curve with a slider: the angle of a throw decides how far it goes. The visitor can move it.",
        message: "Which angle throws a ball the farthest? Move the slider and find out.",
      })}
      tone="violet"
    >
      <Scene height={700} phone={690} width={1440}>
        <Piece
          alt={t("A slider changes the discount and shows the bike’s new price.")}
          at={[40, 120, 360, -6]}
          name="lessonTry"
          phone={[-20, 300, 230, -6]}
        />
        <Piece
          alt={t("A budget with amounts you can change for a market stall and ads.")}
          at={[1040, 110, 360, 6]}
          name="lessonBudget"
          phone={[190, 316, 230, 6]}
        />
        <Play at={[425, 70, 590, 0]} phone={[16, 34, 358, 1]}>
          <PlayableCurve />
        </Play>
        <Cast at={[610, 440, 240, 0]} layer={4} name="zu-wow" phone={[120, 530, 150, 0]} />
      </Scene>
    </CenterIdea>
  );
}

/** Where a screen as tall as its card starts, and how much higher a phone's shorter card starts it. */
const TALL_TOP = 160;
const PHONE_LIFT = 25;

type Tool = {
  alt?: string;
  line: string;
  name: string;
  piece: PieceName;
  tone: Exclude<Tone, "paper">;
  /** Where its picture starts: lower for one too short to reach the card's foot, higher to show its question. */
  top?: number;
};

async function getOtherTools(): Promise<readonly Tool[]> {
  const t = await getExtracted("marketing");

  return [
    {
      alt: t("Brazil selected on a map of the Americas."),
      line: t("Find a country by its coast"),
      name: t({ description: "A lesson tool: maps to explore.", message: "Maps" }),
      piece: "lessonMap",
      tone: "mint",
    },
    {
      alt: t("A lesson’s screen on SQL: a query and the table it answers with."),
      line: t("Write it, run it, fix it"),
      name: t({ description: "A lesson tool: writing and running code.", message: "Code" }),
      piece: "lessonSql",
      tone: "blue",
    },
    {
      alt: t("A hand-drawn mug beside the lesson’s rectangle, oval and curved handle."),
      line: t("Draw on the screen or on paper"),
      name: t({
        description: "The subject of a lesson on drawing by hand.",
        message: "Freehand drawing",
      }),
      piece: "lessonSketch",
      tone: "peach",
    },
    {
      line: t("Build a molecule, atom by atom"),
      name: t({ description: "A lesson tool: building molecules.", message: "Chemistry" }),
      piece: "molecule",
      tone: "violet",
      top: 225,
    },
    {
      line: t("Drag a corner and its angles follow"),
      name: t({ description: "A lesson tool: shapes to move.", message: "Geometry" }),
      piece: "triangle",
      tone: "sky",
    },
    {
      line: t("Keep both sides level"),
      name: t({
        description: "A lesson tool: a scale that balances an equation.",
        message: "Algebra",
      }),
      piece: "balance",
      tone: "mint",
      top: 200,
    },
    {
      line: t("See the notes as you hear them"),
      name: t({ description: "A lesson tool: sheet music that plays.", message: "Sheet music" }),
      piece: "notation",
      tone: "peach",
      top: 210,
    },
    {
      alt: t("A lesson asks which layer of Earth number 3 is, with three names to pick from."),
      line: t({
        description:
          "On a card about pictures in lessons: the learner picks the right name for each numbered part.",
        message: "Name each part",
      }),
      name: t({ description: "A lesson tool: pictures with parts to name.", message: "Diagrams" }),
      piece: "earth",
      tone: "blue",
      top: 128,
    },
    {
      alt: t("A budget with amounts you can change for a market stall and ads."),
      line: t("Split your money and see what’s left"),
      name: t({ description: "A lesson tool: a budget to split.", message: "Budgets" }),
      piece: "lessonBudget",
      tone: "violet",
    },
  ];
}

/** The tools a learner meets in other subjects, one card each. */
export async function OtherTools() {
  const [t, tools] = await Promise.all([getExtracted("marketing"), getOtherTools()]);

  return (
    <Field aria-labelledby="other-tools" tone="paper">
      <div className="st-wrap st-room">
        <Headline id="other-tools">
          {t.rich({
            description:
              "On the Hands-on practice page, over cards of other tools lessons use, such as maps and code. <em> marks the part on its own line.",
            message: "A tool for <em>every subject.</em>",
            values: { em },
          })}
        </Headline>
        <ul className="st-wall st-tools">
          {tools.map(({ alt, line, name, piece, tone, top = TALL_TOP }, index) => (
            <StillPoster key={name} name={name} note={line} tone={tone}>
              <Piece
                alt={alt}
                at={[44, top, 300, index % 2 === 0 ? -3 : 3]}
                name={piece}
                phone={[25, Math.max(top, TALL_TOP) - PHONE_LIFT, 300, index % 2 === 0 ? -3 : 3]}
              />
            </StillPoster>
          ))}
        </ul>
      </div>
    </Field>
  );
}
