import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type Idea } from "../idea-section";
import { Cast, Piece } from "../poster-art";
import { CvSheet } from "./drawings";

async function getCheckIdea(): Promise<Idea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "On the Personal page page, over a skill with a check, which means the person passed a test of it. <em> marks the part on its own line.",
      message: "A check means <em>you passed.</em>",
      values: { em },
    }),
    id: "check",
    lead: t({
      description: "Under “A check means you passed.”",
      message:
        "Take a skill’s test on your own, with no hints. Pass, and anyone can open the check to see what it covered.",
    }),
    scene: (
      <Scene height={820} phone={610}>
        <Piece
          alt={t({
            description: "Describes a picture of an example person's page.",
            message: "A list of skills, with a check on the ones they passed a test for.",
          })}
          at={[-20, 90, 400, -4]}
          name="personSkills"
          phone={[12, 26, 290, -4]}
        />
        <Piece
          alt={t({
            description: "Describes a picture of the test behind a skill on somebody's page.",
            message: "A passed SQL test: the date, 20 questions, no hints and what it covered.",
          })}
          at={[250, 400, 350, 4]}
          layer={3}
          name="personSkill"
          phone={[116, 306, 256, 4]}
        />
      </Scene>
    ),
    tone: "blue",
  };
}

async function getProjectsIdea(): Promise<Idea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "On the Personal page page, over somebody's projects and what they like. <em> marks the part on its own line.",
      message: "More than <em>a job title.</em>",
      values: { em },
    }),
    id: "projects",
    lead: t({
      description: "Under “More than a job title.”",
      message:
        "Show what you’ve made, with pictures, and what you like to read, watch, play and do.",
    }),
    scene: (
      <Scene height={860} phone={620}>
        <Piece
          alt={t({
            description: "Describes a picture of an example person's page.",
            message: "Things they made, each with a picture and a line about it.",
          })}
          at={[250, 60, 350, 4]}
          cut={760}
          name="personProjects"
          phone={[138, 20, 240, 4]}
        />
        <Piece
          alt={t({
            description: "Describes a picture of an example person's page.",
            message: "What they like: novels, records, chess and baking.",
          })}
          at={[-30, 420, 360, -5]}
          layer={3}
          name="personInterests"
          phone={[12, 330, 250, -5]}
        />
      </Scene>
    ),
    tone: "peach",
  };
}

async function getStartIdea(): Promise<Idea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "On the Personal page page: over a list of what somebody shows on their page, each thing with a switch. <em> marks the part on its own line.",
      message: "You choose <em>what shows.</em>",
      values: { em },
    }),
    id: "start",
    lead: t({
      description: "Under “You choose what shows.” The file is their CV.",
      message:
        "Add your CV and we fill in your page, or write it yourself. Nobody sees it until you publish it.",
    }),
    scene: (
      <Scene height={840} phone={600}>
        <CvSheet at={[0, 70, 340, -7]} phone={[14, 20, 220, -7]} />
        <Piece
          alt={t({
            description: "Describes a picture of what somebody chooses to show on their page.",
            message:
              "Who can find the page, where they worked and what they made, each with a switch.",
          })}
          at={[220, 180, 370, 3]}
          cut={550}
          layer={3}
          name="personSwitches"
          phone={[118, 120, 256, 3]}
        />
      </Scene>
    ),
    tone: "sky",
  };
}

async function getShareIdea(): Promise<Idea> {
  const t = await getExtracted("marketing");

  return {
    headline: t.rich({
      description:
        "On the Personal page page, over a code that opens the page when somebody scans it. <em> marks the part on its own line.",
      message: "Hand it over <em>in one scan.</em>",
      values: { em },
    }),
    id: "share",
    lead: t({
      description: "Under “Hand it over in one scan.”: two ways to give somebody the page.",
      message: "Hold up the code when you meet someone, or send the link.",
    }),
    scene: (
      <Scene height={800} phone={520}>
        <Piece
          alt={t({
            description: "Describes a picture: a code to scan with a phone's camera.",
            message: "A name, what they do for a living and a code that opens the page.",
          })}
          at={[80, 80, 430, -3]}
          layer={3}
          name="personCode"
          phone={[48, 24, 290, -3]}
        />
        <Cast at={[400, 500, 250, 8]} layer={4} name="beep-happy" phone={[256, 380, 130, 8]} />
      </Scene>
    ),
    tone: "mint",
  };
}

/** Why have one, what else is on it, how it starts and how somebody gets it. */
export function getPersonalPageIdeas(): Promise<Idea[]> {
  return Promise.all([getCheckIdea(), getProjectsIdea(), getStartIdea(), getShareIdea()]);
}
