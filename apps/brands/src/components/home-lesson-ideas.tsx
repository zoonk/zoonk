import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { Cast, Piece } from "./pieces";

export function WhyIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: a lesson that shows why a product is worth it sells it. <em> marks the part on its own line.",
        message: "Sell it by <em>showing it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Sell it by showing it.”",
        message:
          "Start with a problem people know. Then show each way to solve it, yours included: what it’s good for and where it stops.",
      })}
      scene={
        <Scene height={760} phone={600}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A roastery’s lesson opening on a photo of a cup and a question: your coffee tastes sour, what went wrong?",
            })}
            at={[0, 40, 310, -5]}
            cut={570}
            name="sourCup"
            phone={[14, 20, 210, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "Three ways to a good cup, pods, a café and the roastery’s own beans, each with what it’s good for and where it stops.",
            })}
            at={[300, 200, 310, 4]}
            cut={520}
            layer={3}
            name="waysToCoffee"
            phone={[156, 260, 210, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

export function HowToIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site: a lesson teaches how to use a product, one thing to press on each screen. <em> marks the part on its own line.",
        message: "Teach it <em>one tap at a time.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Teach it one tap at a time.”",
        message:
          "Your real photos and screens, with a ring on what to press. It opens at once, no account needed.",
      })}
      scene={
        <Scene height={720} phone={570}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A robot maker’s lesson opening on what you’ll have at the end: a photo of the arm reaching a box.",
            })}
            at={[0, 40, 300, -4]}
            cut={420}
            name="newSpot"
            phone={[14, 20, 220, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The next step: the arm’s own screen, with a ring on the button to press.",
            })}
            at={[290, 230, 320, 4]}
            cut={420}
            layer={3}
            name="saveSpot"
            phone={[146, 260, 224, 4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export function CourseIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site, after how one lesson teaches one thing: a company puts its lessons together as a course. <em> marks the part on its own line.",
        message: "Make it <em>a whole course.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Make it a whole course.”",
        message:
          "Put your lessons in order, in chapters. People leave, come back another day, and it opens where they stopped. No account needed.",
      })}
      scene={
        <Scene height={760} phone={590}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A roastery’s course on café coffee at home: three chapters, four lessons done, the next one in bold and a button to continue.",
            })}
            at={[8, 24, 306, -4]}
            name="course"
            phone={[14, 16, 226, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "The end of a lesson: a check, how far the course has come, and a button to the next lesson.",
            })}
            at={[288, 290, 316, 4]}
            layer={3}
            name="courseNext"
            phone={[150, 270, 222, 4]}
          />
        </Scene>
      }
      tone="mint"
    />
  );
}

export function OwnSiteIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site: a lesson plays inside a page of the company's own website, such as a help article. “It” is the lesson. <em> marks the part on its own line.",
        message: "Put it <em>on your own site.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Put it on your own site.”",
        message:
          "Paste one line of code, and the lesson plays inside your help page or your shop, in your own colors and typeface.",
      })}
      scene={
        <Scene height={860} phone={620}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A roastery’s own shop: this week’s beans, and under them a lesson that asks why your coffee tastes sour.",
            })}
            at={[0, 30, 320, -4]}
            name="shopPage"
            phone={[14, 20, 220, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A help page on a booking app’s own website, with a lesson playing between its lines.",
            })}
            at={[280, 80, 330, 4]}
            layer={3}
            name="helpPage"
            phone={[150, 110, 226, 4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export function NumbersIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: a company sees the screen where people leave each lesson. <em> marks the part on its own line.",
        message: "See where <em>they stop.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “See where they stop.”",
        message:
          "How many people opened each lesson, how far they got and how many went on to your product. And what they looked for and didn’t find.",
      })}
      scene={
        <Scene height={780} phone={600}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A lesson’s pictures in a row, with how many people got to each.",
            })}
            at={[0, 40, 330, -4]}
            cut={515}
            name="numbers"
            phone={[14, 20, 216, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What people asked for, with how many asked for each.",
            })}
            at={[300, 280, 310, 4]}
            cut={460}
            layer={3}
            name="questions"
            phone={[156, 290, 214, 4]}
          />
          <Cast at={[40, 610, 170, -4]} layer={4} name="zu-think" phone={[18, 440, 120, -4]} />
        </Scene>
      }
      tone="violet"
    >
      <p className="st-lead brands-or">
        {t({
          description:
            "Under the counts a company sees, which name nobody. Someone who learns can log in and agree to share their progress with it.",
          message: "People who log in and share with you show you who they are too.",
        })}
      </p>
    </IdeaField>
  );
}
