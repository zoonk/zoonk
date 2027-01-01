import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";
import { Piece } from "./pieces";

/** A language class's week, each student with their minutes. */
export async function WeekScene() {
  const t = await getExtracted();

  return (
    <Scene height={700} phone={480}>
      <Piece
        alt={t({
          description: "Describes a picture for people who can't see it.",
          message: "A Spanish class’s week: each student’s minutes, with a check on who did them.",
        })}
        at={[110, 60, 380, 4]}
        cut={570}
        name="language"
        phone={[50, 20, 290, 4]}
      />
    </Scene>
  );
}

/** A class that learns a language, and the way in for whoever taught one with Duolingo for Schools. */
export async function LanguageIdea({ tone }: Pick<ComponentProps<typeof IdeaField>, "tone">) {
  const t = await getExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "A class learns a language, and each student is at a different place in it. <em> marks the part on its own line.",
        message: "Teach a language. <em>Meet every level.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Teach a language. Meet every level.”",
        message:
          "Spanish, English, French and many more, with each student at their own place. Choose how many minutes a week, and see who did them.",
      })}
      scene={<WeekScene />}
      tone={tone}
    >
      <Link className="st-more st-idea-link" href="/duolingo-for-schools">
        {t({
          description:
            "Leads to the page for teachers whose classes are in Duolingo for Schools. Keep the name.",
          message: "Coming from Duolingo for Schools?",
        })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}
