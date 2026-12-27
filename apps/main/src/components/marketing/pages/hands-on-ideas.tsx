import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type Idea } from "../idea-section";
import { Cast, Piece, Prop } from "../poster-art";

/** What a page tells about one tool: its headline, a line under it and the tool at work. */
export type ToolIdea = Pick<Idea, "headline" | "lead" | "scene">;

export async function getSpeechIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "Over a lesson where the learner records a short speech and gets feedback on it. <em> marks the part on its own line.",
      message: "Give your speech <em>out loud.</em>",
      values: { em },
    }),
    lead: t(
      "Record what you’d say to your team. See which words made it clear how someone could help.",
    ),
    scene: (
      <Scene height={810} phone={520}>
        <Piece
          alt={t("A recorded request with the last question underlined and its effect explained.")}
          at={[70, 130, 450, 3]}
          name="lessonSpeech"
          phone={[20, 40, 345, 2]}
        />
        <Cast at={[-80, 500, 260, -6]} layer={4} name="otto-happy" phone={[6, 330, 150, -6]} />
      </Scene>
    ),
  };
}

export async function getExperimentIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "Over a physics experiment in a lesson: two rods, one of them charged, near strips of paper. <em> marks the part on its own line.",
      message: "Which rod <em>attracts the paper?</em>",
      values: { em },
    }),
    lead: t(
      "The fan moves the paper too. Turn it off, bring the rods closer and compare the two strips.",
    ),
    scene: (
      <Scene height={980} phone={730}>
        <Piece
          alt={t("An experiment with the fan off and two rods held close to strips of paper.")}
          at={[90, 90, 440, -3]}
          name="lessonRods"
          phone={[25, 30, 320, -2]}
        />
        <Cast at={[470, 640, 230, 7]} layer={4} name="beep-wow" phone={[262, 590, 125, 7]} />
      </Scene>
    ),
  };
}

/** Two sounds that cancel out: the learner slides one wave along the other. */
export async function getWavesIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "Over a lesson on sound waves: two equal sounds, one half a wave later, cancel out. <em> marks the part on its own line.",
      message: "Add two sounds. <em>Get silence.</em>",
      values: { em },
    }),
    lead: t(
      "Slide one wave along the other until they cancel out. It’s what noise-canceling headphones do.",
    ),
    scene: (
      <Scene height={900} phone={640}>
        <Piece
          alt={t("A lesson on sound waves: two waves that cancel out, and why nothing is left.")}
          at={[80, 80, 430, 3]}
          name="lessonWaves"
          phone={[28, 30, 320, 2]}
        />
        <Cast at={[-60, 560, 240, -6]} layer={4} name="zu-wow" phone={[-8, 480, 140, -6]} />
      </Scene>
    ),
  };
}

/** Word of mouth, round after round: how many people pass it on decides how far it goes. */
export async function getWordOfMouthIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "Over a business lesson about word of mouth, on a drawing of customers who tell others. <em> marks the part on its own line.",
      message: "Will people <em>tell their friends?</em>",
      values: { em },
    }),
    lead: t(
      "Choose how many customers pass it on, then watch the word spread or die out, round after round.",
    ),
    scene: (
      <Scene height={900} phone={640}>
        <Piece
          alt={t("A lesson on word of mouth: columns of people that double with every round.")}
          at={[50, 80, 430, -3]}
          name="lessonWordOfMouth"
          phone={[28, 30, 320, -2]}
        />
        <Prop at={[420, 330, 220, 8]} layer={4} name="economics" phone={[262, 262, 122, 8]} />
      </Scene>
    ),
  };
}

export async function getDrawingIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "Over a drawing lesson: a mug drawn from a rectangle, an oval and a handle. <em> marks the part on its own line.",
      message: "Draw a mug <em>in three shapes.</em>",
      values: { em },
    }),
    lead: t(
      "Sketch on the screen or take a photo of your drawing. Compare it with the example and see where the handle meets the mug.",
    ),
    scene: (
      <Scene height={760} phone={520}>
        <Piece
          alt={t("A hand-drawn mug beside the lesson’s rectangle, oval and curved handle.")}
          at={[60, 120, 460, -3]}
          name="lessonSketch"
          phone={[22, 40, 340, -2]}
        />
        <Prop at={[400, 450, 250, 8]} layer={4} name="drawing" phone={[238, 352, 140, 8]} />
      </Scene>
    ),
  };
}

export async function getWritingIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "On the Hands-on practice page, over a creative writing lesson that marks the learner's best line. <em> marks the part on its own line.",
      message: "Write a story. <em>See what works.</em>",
      values: { em },
    }),
    lead: t("Write a few lines of your own. We mark one and tell you what it does to a reader."),
    scene: (
      <Scene height={820} phone={540}>
        <Piece
          alt={t("The first lines of a story, with the last one underlined and explained.")}
          at={[60, 120, 460, 3]}
          name="lessonStory"
          phone={[22, 40, 340, 2]}
        />
        <Prop
          at={[-90, 530, 240, -8]}
          layer={4}
          name="creative-writing"
          phone={[4, 380, 130, -8]}
        />
      </Scene>
    ),
  };
}

export async function getCallIdea(): Promise<ToolIdea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "On the Hands-on practice page, over a practice call with a character. <em> marks the part on its own line.",
      message: "Rehearse <em>the real conversation.</em>",
      values: { em },
    }),
    lead: t(
      "Rent an apartment, order dinner or see a doctor. A character answers you out loud, and after the call you see what to say better.",
    ),
    scene: (
      <Scene height={900} phone={680}>
        <Piece
          alt={t("A practice call in progress: both sides of the conversation so far.")}
          at={[110, 90, 400, -3]}
          name="call"
          phone={[30, 30, 310, -2]}
        />
        <Cast at={[390, 560, 270, 7]} layer={4} name="zu-kind" phone={[232, 480, 152, 7]} />
      </Scene>
    ),
  };
}
