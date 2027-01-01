import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { WallScene } from "./scene/course-scenes";
import { CallScene, FileScene, LawScene, MonthScene, SeenScene } from "./scene/home-scenes";

export function SubjectIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      clip
      headline={t.rich({
        description:
          "On the teams' site: a company asks for training on any subject. <em> marks the part on its own line.",
        message: "Type a subject. <em>Get a course.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Type a subject. Get a course.”",
        message:
          "Excel, English, how to lead a team. If nobody has asked for yours yet, we write it.",
      })}
      scene={<WallScene />}
      tone="mint"
    />
  );
}

export function RequiredIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the teams' site: we read the laws on training at work, so a company doesn't have to. <em> marks the part on its own line.",
        message: "Training laws, <em>already read.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Training laws, already read.”",
        message:
          "For Brazil, the United States, Europe and the United Kingdom. You pick yours, and everybody has it by its day.",
      })}
      scene={<LawScene />}
      tone="paper"
    >
      <Link className="st-more st-idea-link" href="/required">
        {t({
          description: "Leads to a page that lists the laws on training at work, by place.",
          message: "See every law",
        })}
        <ChevronRightIcon aria-hidden="true" />
      </Link>
    </IdeaField>
  );
}

export function CallIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the teams' site: people practice a difficult phone call with an AI before the real one. <em> marks the part on its own line.",
        message: "The hard call, <em>before the hard call.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “The hard call, before the hard call.”",
        message:
          "Support, sales, or a hard talk with someone on the team. The other person is an AI that hides something and can hang up.",
      })}
      scene={<CallScene />}
      tone="violet"
    />
  );
}

export function FileIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the teams' site: a company adds its own document and gets a course from it. <em> marks the part on its own line.",
        message: "Drop a file. <em>Get a course.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Drop a file. Get a course.”",
        message:
          "Your refund policy, a manual, a price list. You read the course before anybody gets it.",
      })}
      scene={<FileScene />}
      tone="sky"
    />
  );
}

/** The road crosses the whole poster, so its words stand over it. */
export function FirstDayIdea() {
  const t = useExtracted();

  return (
    <Field tone="mint">
      <div className="st-wrap st-center teams-first-day">
        <Headline>
          {t.rich({
            description:
              "On the teams' site: a new person's first weeks at a company are prepared before they arrive. <em> marks the part on its own line.",
            message: "Day one, <em>already planned.</em>",
            values: { em },
          })}
        </Headline>
        <p className="st-lead">
          {t({
            description: "Under “Day one, already planned.”",
            message:
              "Lessons, first practice calls and a person to meet, in the order someone new needs them.",
          })}
        </p>
        <MonthScene />
      </div>
    </Field>
  );
}

export function SeenIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the teams' site: a company sees who finished a course, and never a person's wrong answers. <em> marks the part on its own line.",
        message: "You see who finished. <em>Never what they got wrong.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “You see who finished. Never what they got wrong.”",
        message: "Who finished, and who passed. Their wrong answers stay with them.",
      })}
      scene={<SeenScene />}
      tone="violet"
    />
  );
}
