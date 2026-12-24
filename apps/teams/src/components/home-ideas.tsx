import { Link } from "@zoonk/learner-web/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { Scene } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Piece } from "./pieces";

export function SubjectIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the teams' site: a company asks for training on any subject. <em> marks the part on its own line.",
        message: "Type a subject. <em>Get a course.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Type a subject. Get a course.”",
        message:
          "Excel for the office, English for sales, how to lead a team. Give one and see who finished, or let people pick their own. If nobody has asked for it yet, we write it.",
      })}
      scene={
        <Scene height={880} phone={640}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A company’s page for any subject, with courses by kind of work.",
            })}
            at={[0, 70, 330, -5]}
            cut={705}
            name="zoonkCourses"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Inside an Excel lesson: a formula somebody wrote, checked at once.",
            })}
            at={[280, 200, 330, 4]}
            layer={3}
            name="zoonkLesson"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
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
          "On the teams' site: the training a law asks a company for already exists. <em> marks the part on its own line.",
        message: "What the law asks, <em>already written.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “What the law asks, already written.”",
        message:
          "Harassment, privacy, phishing and more, for Brazil, the United States, Europe and the United Kingdom. Each course shows what the law asks and the lesson that covers it. Change it, or bring your own.",
      })}
      scene={
        <Scene height={940} phone={670}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What the law asks a company in New York, and what most companies add.",
            })}
            at={[0, 70, 330, -5]}
            cut={690}
            name="library"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message:
                "How many people took a training New York’s law asks for, and what the company still has to do.",
            })}
            at={[280, 200, 330, 4]}
            layer={3}
            name="required"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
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
          "Support, sales, or a hard talk with someone on the team. The other person is an AI that wants something, hides something and can hang up. Then they go back to the moment it went wrong.",
      })}
      scene={
        <Scene height={880} phone={640}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A practice call with a hotel that wants a discount.",
            })}
            at={[0, 70, 330, -5]}
            name="salesCall"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "How a call ended, and the moment that turned it.",
            })}
            at={[280, 200, 330, 4]}
            cut={680}
            layer={3}
            name="callEnded"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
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
          "Your refund policy, a manual, a price list. Or say it in a sentence, here or in the Claude or ChatGPT you already use. You read the course before anybody gets it.",
      })}
      scene={
        <Scene height={860} phone={620}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "A sentence and a file, about to become a course.",
            })}
            at={[0, 70, 330, -5]}
            cut={585}
            name="courseStart"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The course, with what the file says and the course leaves out.",
            })}
            at={[280, 200, 330, 4]}
            cut={640}
            layer={3}
            name="courseDraft"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
      tone="sky"
    />
  );
}

export function FirstDayIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the teams' site: a new person's first weeks at a company are prepared before they arrive. <em> marks the part on its own line.",
        message: "Day one, <em>already planned.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Day one, already planned.”",
        message:
          "Lessons, first practice calls and a person to meet, in the order someone new needs them.",
      })}
      scene={
        <Scene height={860} phone={620}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "The day a new person starts.",
            })}
            at={[0, 70, 330, -5]}
            cut={490}
            name="firstDay"
            phone={[14, 20, 220, -5]}
          />
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "Their first month, seen by whoever leads them.",
            })}
            at={[280, 200, 330, 4]}
            cut={585}
            layer={3}
            name="newHire"
            phone={[156, 180, 215, 4]}
          />
        </Scene>
      }
      tone="mint"
    />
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
        message:
          "Who finished, who passed, and what a team finds hard, without names. Each person picks one practice to show you. Their wrong answers stay with them.",
      })}
      scene={
        <Scene height={820} phone={650}>
          <Piece
            alt={t({
              description: "Describes a picture for people who can't see it.",
              message: "What a manager sees about one person.",
            })}
            at={[90, 60, 380, -4]}
            cut={700}
            name="person"
            phone={[50, 20, 290, -4]}
          />
        </Scene>
      }
      tone="violet"
    />
  );
}
