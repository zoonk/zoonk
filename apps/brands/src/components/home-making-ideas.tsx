import { Link } from "@/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Cast, Piece } from "./pieces";

export function DocsIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site: a company makes a course out of the help pages it already has. <em> marks the part on its own line.",
        message: "Start from <em>what you have.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Start from what you have.”",
        message:
          "Paste a link to your help pages, your docs or an old course. AI turns them into lessons, one step at a time. You check each one before anyone sees it.",
      })}
      scene={
        <Scene height={760} phone={600}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A booking app’s course, made from its help pages: three chapters, three lessons ready and one being written.",
            })}
            at={[6, 30, 310, -4]}
            name="docsCourse"
            phone={[14, 16, 226, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A step of one of its lessons: the switch to turn on, and where it is.",
            })}
            at={[304, 190, 300, 5]}
            layer={3}
            name="docsStep"
            phone={[170, 190, 206, 5]}
          />
        </Scene>
      }
      tone="violet"
    />
  );
}

export function PicturesIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: how little a company needs to make a lesson. <em> marks the part on its own line.",
        message: "Five pictures <em>make a lesson.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Five pictures make a lesson.”",
        message:
          "Add your photos or screenshots, put a ring on what to press and write one line under each. Then print its code on your box, your counter or your receipts.",
      })}
      scene={
        <Scene height={780} phone={590}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "Making a lesson: its five pictures in a row, one of them large with a ring being placed on it, and the line under it.",
            })}
            at={[0, 40, 350, -4]}
            cut={625}
            name="maker"
            phone={[14, 20, 250, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The lesson on the company’s page: a code to scan and its address.",
            })}
            at={[330, 330, 290, 5]}
            layer={3}
            name="published"
            phone={[196, 330, 184, 5]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export function AIIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site, after making a lesson by hand: the AI a company already uses can make it. “Ask” is asking it to do that, never asking it a question. <em> marks the part on its own line.",
        message: "Or ask <em>your AI.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Or ask your AI.”",
        message:
          "Claude, ChatGPT, Grok or Muse does the task in your product, takes a picture at each step and writes the lines. You approve.",
      })}
      scene={
        <Scene height={720} phone={560}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "Somebody at a booking app asks their AI for a lesson. It answers with four pictures it took, a line for each and a button to approve.",
            })}
            at={[100, 40, 380, -3]}
            name="askAI"
            phone={[52, 20, 286, -3]}
          />
        </Scene>
      }
      tone="blue"
    >
      <Link className="st-more st-idea-link" href="/docs">
        {t({
          description:
            "Leads to the guide on connecting a company's page to Claude, ChatGPT and others.",
          message: "How to connect your AI",
        })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}

export function FilmIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site, the third way to make a lesson: record a video of the task a single time. <em> marks the part on its own line.",
        message: "Or film it once. <em>Get the steps.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Or film it once. Get the steps.”",
        message:
          "Do the task on camera, start to finish. You get a picture and a line for each step, ready to check. The full video stays on your device, and AI sees only pictures from it.",
      })}
      scene={
        <Scene height={760} phone={610}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A video of an iced coffee being made, while its steps are found.",
            })}
            at={[0, 40, 300, -5]}
            cut={430}
            name="film"
            phone={[14, 20, 212, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The lesson it became: a picture for each step, and a line under it.",
            })}
            at={[290, 160, 320, 4]}
            cut={620}
            layer={3}
            name="draft"
            phone={[150, 180, 222, 4]}
          />
          <Cast at={[60, 520, 180, -5]} layer={4} name="zu-cheer" phone={[26, 420, 124, -5]} />
        </Scene>
      }
      tone="mint"
    />
  );
}
