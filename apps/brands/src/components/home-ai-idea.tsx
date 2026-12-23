import { Link } from "@/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { type Placed, Scene, placeStyle } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon, FingerprintIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";

const COURSE_PLACE: Placed = { at: [20, 60, 430, -2], phone: [16, 10, 340, -2] };
const UPDATE_PLACE: Placed = { at: [250, 580, 350, 3], phone: [84, 510, 290, 3] };

function Chat({ children, layer, place }: { children: ReactNode; layer: number; place: Placed }) {
  return (
    <div className="st-figure brands-chat st-card" style={placeStyle({ ...place, layer })}>
      {children}
    </div>
  );
}

/** What a founder says to their own AI, the lessons it wrote, and the one thing left for them to do. */
function CourseChat() {
  const t = useExtracted();

  const lessons = [
    t({
      description: "In a drawn chat, a lesson an AI wrote for a made-up bike shop's customers.",
      message: "Fix a flat tire",
    }),
    t({
      description: "In a drawn chat, a lesson an AI wrote for a made-up bike shop's customers.",
      message: "Set your saddle height",
    }),
    t({
      description: "In a drawn chat, a lesson an AI wrote for a made-up bike shop's customers.",
      message: "Clean and oil your chain",
    }),
    t({
      description: "In a drawn chat, a lesson an AI wrote for a made-up bike shop's customers.",
      message: "Adjust your brakes",
    }),
  ];

  return (
    <Chat layer={2} place={COURSE_PLACE}>
      <p className="brands-chat-ask">
        {t({
          description:
            "In a drawn chat, what a company's founder types to their own AI, such as Claude. The company is a made-up bike shop.",
          message: "Turn our help center into a course for new customers.",
        })}
      </p>
      <p>
        {t({
          description:
            "In the drawn chat, the AI's answer. Under it is the list of lessons it wrote.",
          message: "Done. I read 38 pages and wrote 4 lessons:",
        })}
      </p>
      <ol className="brands-chat-lessons">
        {lessons.map((lesson) => (
          <li key={lesson}>{lesson}</li>
        ))}
      </ol>
      <p className="brands-chat-approve">
        <FingerprintIcon aria-hidden="true" />
        {t({
          description: "On the drawn chat's button, which publishes what the AI wrote.",
          message: "Approve",
        })}
      </p>
    </Chat>
  );
}

/** Later, one sentence keeps a lesson true. */
function UpdateChat() {
  const t = useExtracted();

  return (
    <Chat layer={3} place={UPDATE_PLACE}>
      <p className="brands-chat-ask">
        {t({
          description:
            "In a second drawn chat, what the founder types to their AI later, so it updates a lesson.",
          message: "Returns are now 60 days.",
        })}
      </p>
      <div className="brands-chat-change">
        <del>
          {t({
            description: "In the drawn chat, a lesson's line before the change, crossed out.",
            message: "Return any part within 30 days.",
          })}
        </del>
        <ins>
          {t({
            description: "In the drawn chat, the same line after the change.",
            message: "Return any part within 60 days.",
          })}
        </ins>
      </div>
    </Chat>
  );
}

/** Who writes the lessons: the AI a company already uses, or us. */
export function AIIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      flip
      headline={t.rich({
        description:
          "On the companies' site, to a founder with no time to write courses: the AI they already use can write them. “Ask” is asking it to do that, never asking it a question. <em> marks the part on its own line.",
        message: "No time to write? <em>Ask your AI.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “No time to write? Ask your AI.”",
        message:
          "Claude, ChatGPT, Grok or Muse reads your help pages, manuals and tickets, writes the lessons and updates them. You approve.",
      })}
      scene={
        <Scene height={880} phone={830}>
          <CourseChat />
          <UpdateChat />
        </Scene>
      }
      tone="blue"
    >
      <p className="st-lead brands-or">
        {t({
          description:
            "After saying a company's own AI can write its lessons: a company that connects no AI gets everything written by us.",
          message: "Don’t use one? We write everything for you.",
        })}
      </p>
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
