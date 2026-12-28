import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { Cast, Piece } from "./pieces";

export function CoursesIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: a company's academy has courses that show what people can solve with its products. <em> marks the part on its own line.",
        message: "Show what your product <em>can do.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Show what your product can do.”",
        message:
          "Courses on the problems your customers have, with your product doing its part. And how to use it, step by step.",
      })}
      scene={
        <Scene height={880} phone={640}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A booking app’s academy, opening on a course about clients who don’t show up.",
            })}
            at={[-20, 90, 320, -5]}
            cut={688}
            name="booking"
            phone={[14, 20, 215, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A robot maker’s academy, opening on a course about running a machine all night.",
            })}
            at={[270, 190, 320, 4]}
            cut={684}
            layer={3}
            name="robots"
            phone={[160, 170, 215, 4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export function ProblemIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site: a company's customers can also type a problem no course covers yet. <em> marks the part on its own line.",
        message: "Or they bring <em>their own.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Or they bring their own.”",
        message:
          "They type a problem or drop a photo. Your academy answers with lessons that use your products.",
      })}
      scene={
        <Scene height={860} phone={640}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A bike shop’s academy, where someone typed their problem and added a photo.",
            })}
            at={[10, 60, 330, -4]}
            cut={440}
            name="bikes"
            phone={[16, 20, 230, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What the page understood, and three of the shop’s products that help.",
            })}
            at={[270, 210, 340, 3]}
            cut={622}
            layer={3}
            name="understood"
            phone={[140, 190, 235, 3]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export function DocsIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: a company adds its documents and we write lessons from them. <em> marks the part on its own line.",
        message: "Drop your docs. <em>We write the lessons.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Drop your docs. We write the lessons.”",
        message:
          "A help center, a PDF, a folder on GitHub. Your page is good without them and better with them.",
      })}
      scene={
        <Scene height={820} phone={600}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A company’s documents.",
            })}
            at={[0, 80, 330, -5]}
            cut={570}
            name="docs"
            phone={[14, 20, 215, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Asking for a new course, from what people keep asking for.",
            })}
            at={[260, 220, 330, 4]}
            cut={515}
            layer={3}
            name="newCourse"
            phone={[158, 180, 215, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

export function StuckIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: a company sees which problems its customers have most. <em> marks the part on its own line.",
        message: "See where <em>they get stuck.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “See where they get stuck.”",
        message: "The questions people bring, counted. The ones no lesson answers yet come first.",
      })}
      scene={
        <Scene height={760} phone={535}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Problems people have, with how many have each.",
            })}
            at={[120, 50, 356, 4]}
            cut={590}
            name="problems"
            phone={[60, 20, 262, 4]}
          />
          <Cast at={[330, 590, 190, 6]} layer={4} name="zu-think" phone={[226, 424, 112, 6]} />
        </Scene>
      }
      tone="violet"
    />
  );
}

export function PeopleIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site: a company sees the people learning on its page. <em> marks the part on its own line.",
        message: "Know who’s <em>learning.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Know who’s learning.”",
        message: "Names and emails, what each person wants to do and how far they got.",
      })}
      scene={
        <Scene height={760} phone={520}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The people learning, with their emails and the lessons they finished.",
            })}
            at={[100, 60, 380, -4]}
            cut={642}
            name="people"
            phone={[60, 20, 270, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export function HiringIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: people prepare for a company's job openings on its page, so they already know its product. <em> marks the part on its own line.",
        message: "Hire people who <em>already know it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Hire people who already know it.”",
        message:
          "Each opening comes with a plan to get ready for it, so people arrive knowing your product.",
      })}
      scene={
        <Scene height={860} phone={600}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A job opening on a company’s page.",
            })}
            at={[20, 80, 330, -4]}
            cut={590}
            name="job"
            phone={[16, 20, 215, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The plan to get ready for it, ending in a practice interview.",
            })}
            at={[270, 220, 330, 4]}
            cut={515}
            layer={3}
            name="jobPlan"
            phone={[158, 150, 215, 4]}
          />
        </Scene>
      }
      tone="mint"
    />
  );
}
