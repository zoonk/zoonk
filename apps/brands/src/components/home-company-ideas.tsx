import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { Piece } from "./pieces";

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
          "Each job gets a whole page: the work, the pay and what you ask for, with the lessons that teach it.",
      })}
      scene={
        <Scene height={860} phone={600}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A job on a company’s page: the pay, the work and what they ask for, with the lessons that teach it.",
            })}
            at={[230, 60, 370, 3]}
            cut={590}
            layer={3}
            name="job"
            phone={[118, 20, 256, 3]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The plan to get ready for it, ending in a practice interview.",
            })}
            at={[-20, 420, 320, -5]}
            cut={440}
            name="jobPlan"
            phone={[14, 330, 220, -5]}
          />
        </Scene>
      }
      tone="mint"
    >
      <p className="st-lead brands-or">
        {t({
          description:
            "Under what a company's job page has. A “check” is the mark beside a skill on somebody's own page.",
          message: "A check on someone’s skill means they passed a test on it, on their own.",
        })}
      </p>
    </IdeaField>
  );
}

export function ProfileIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site: what a company's page on zoonk.com has besides courses. <em> marks the part on its own line.",
        message: "Your products <em>and your people.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Your products and your people.”",
        message:
          "Your page on Zoonk says what each product is for, who works with you, and where else to find you.",
      })}
      scene={
        <Scene height={820} phone={590}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A booking app’s page on Zoonk: its website and links, and what each of its products is for.",
            })}
            at={[0, 60, 350, -4]}
            cut={510}
            name="products"
            phone={[14, 20, 240, -4]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The people who work at the booking app, with their jobs.",
            })}
            at={[270, 380, 330, 4]}
            cut={375}
            layer={3}
            name="team"
            phone={[140, 296, 236, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}
