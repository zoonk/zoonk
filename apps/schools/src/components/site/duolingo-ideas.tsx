import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Say, Scene, back } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Cast, Piece } from "./pieces";

export async function MondayIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "What students do the first Monday after their class moved: they go on with the language. <em> marks the part on its own line.",
        message: "On Monday, <em>they keep going.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “On Monday, they keep going.”",
        message:
          "Each student opens the next lesson, at their own place. You can move anyone ahead or back.",
      })}
      scene={
        <Scene height={575} phone={385}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A student’s Spanish: the next lesson, a button to start it and the week’s minutes.",
            })}
            at={[110, 60, 380, -4]}
            cut={450}
            name="languageStudent"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="paper"
    />
  );
}

export async function MinutesIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A teacher asks a class for some minutes of practice each week and sees who did them. <em> marks the part on its own line.",
        message: "20 minutes a week. <em>See who did it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “20 minutes a week. See who did it.”",
        message:
          "Set it once for the class, or for a few students. It starts again every week, with nothing to grade, and you can download it all for your records.",
      })}
      scene={
        <Scene height={700} phone={480}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "A Spanish class’s week: each student’s minutes, with a check on who did them.",
            })}
            at={[110, 60, 380, 4]}
            cut={570}
            name="language"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export async function WayInIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "Students log in with their class's code and a printed card, so nobody makes accounts for them. <em> marks the part on its own line.",
        message: "A code and a card. <em>They’re in.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “A code and a card. They’re in.”",
        message:
          "No accounts to make and no passwords. Students can use an email of their own, but nobody needs one. And nobody sees an ad.",
      })}
      scene={
        <Scene height={690} phone={470}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The code a class logs in with, and a button to print the students’ cards.",
            })}
            at={[110, 60, 380, -4]}
            cut={556}
            name="keys"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="violet"
    />
  );
}

export async function SamePlaceIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "Beside the language, a teacher has the rest of their class here too. <em> marks the part on its own line.",
        message: "More than <em>the language.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “More than the language.”",
        message: "Attendance, grades and messages to families are in the same place.",
      })}
      scene={
        <Scene height={780} phone={540}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Taking attendance by tapping who’s away.",
            })}
            at={[110, 60, 380, 4]}
            cut={640}
            name="attendance"
            phone={[50, 20, 290, 4]}
          />
        </Scene>
      }
      tone="peach"
    />
  );
}

export async function LeftBehind() {
  const t = await getExtracted();

  return (
    <Say>
      {t.rich({
        description:
          "What a class leaves in Duolingo, said plainly, and what finds a student's level instead. <back> marks the sentence that steps back, and the next one answers it.",
        message:
          "<back>Points, streaks and levels don’t come along.</back> A short check finds where each student is.",
        values: { back },
      })}
    </Say>
  );
}

export async function PriceIdea() {
  const t = await getExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "Said plainly to a teacher who paid nothing for Duolingo for Schools. <em> marks the part on its own line.",
        message: "Theirs was free. <em>Ours has a price.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Theirs was free. Ours has a price.”",
        message:
          "You pay for each student, by the month, and stop any month. Teachers and families cost nothing.",
      })}
      scene={
        <Scene height={560} phone={290}>
          <Cast at={[170, 140, 260, -4]} name="zu-think" phone={[115, 30, 160, -4]} />
        </Scene>
      }
      tone="mint"
    >
      <Link className="st-more st-idea-link" href="/pricing">
        {t({ description: "Leads to the prices page.", message: "See the prices" })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}
