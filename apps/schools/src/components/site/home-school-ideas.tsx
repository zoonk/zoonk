import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Cast, Piece } from "./pieces";
import { AiScene, ReportScene } from "./scenes";

export async function FamiliesIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "Families hear from the school without installing anything. <em> marks the part on its own line.",
        message: "Families know. <em>No app needed.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Families know. No app needed.”",
        message: "Reports arrive in the language they read. A grandmother can listen to hers.",
      })}
      scene={<ReportScene />}
      tone="mint"
    />
  );
}

export async function PrincipalIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "What a principal gets when they open the app in the morning. <em> marks the part on its own line.",
        message: "Open the day. <em>See who needs you.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Open the day. See who needs you.”",
        message:
          "The child nobody has heard from comes first. Then what’s waiting for you, and nothing else.",
      })}
      scene={
        <Scene height={820} phone={580}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A principal’s morning: a family to call, then what’s waiting.",
            })}
            at={[100, 60, 380, -4]}
            cut={625}
            name="principal"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

/** `flip` puts the picture first on a computer, as every second idea of a page does. */
export async function ListIdea({
  flip = false,
  tone,
}: Pick<React.ComponentProps<typeof IdeaField>, "flip" | "tone">) {
  const t = await getExtracted();
  const left = flip ? 60 : 100;

  return (
    <IdeaField
      flip={flip}
      headline={t.rich({
        description:
          "A school gives us its list of students in any file. <em> marks the part on its own line.",
        message: "Bring any list. <em>We’ll read it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Bring any list. We’ll read it.”",
        message:
          "A spreadsheet, a PDF, or names you paste. We ask only about the doubts, and you can undo it.",
      })}
      scene={
        <Scene height={640} phone={440}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A list that was read: 412 students, and two questions.",
            })}
            at={[left + 30, 50, 340, 4]}
            cut={520}
            name="list"
            phone={[90, 10, 250, 4]}
          />
          <Cast
            at={[left + 400, 400, 150, 6]}
            layer={4}
            name="zu-think"
            phone={[14, 330, 96, -6]}
          />
        </Scene>
      }
      tone={tone}
    />
  );
}

export async function DataIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "What a school's students write and do belongs to the school. <em> marks the part on its own line.",
        message: "Their data <em>stays theirs.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Their data stays theirs.”",
        message:
          "No ads, nothing sold, and no AI trained on students’ work. You decide which grades can use AI, and a teacher has the last word.",
      })}
      scene={<AiScene />}
      tone="violet"
    >
      <Link className="st-more st-idea-link" href="/safety">
        {t({
          description: "Leads to how students and their data are protected.",
          message: "How we protect students",
        })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}
