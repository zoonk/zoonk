import { Link } from "@/i18n/navigation";
import { IdeaField } from "@zoonk/ui/components/idea-field";
import { type Placed, Scene, placeStyle } from "@zoonk/ui/components/poster";
import { em } from "@zoonk/ui/components/poster-field";
import { ChevronRightIcon, FingerprintIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const CHAT_PLACE: Placed = { at: [70, 50, 460, 2], phone: [18, 10, 354, 1] };

/** What a founder says to their own AI, what it found, and the one thing left for them to do. */
function Chat() {
  const t = useExtracted();

  return (
    <div className="st-figure brands-chat st-card" style={placeStyle(CHAT_PLACE)}>
      <p className="brands-chat-ask">
        {t({
          description:
            "In a drawn chat, what a company's founder types to their own AI, such as Claude. The company is a made-up bike shop.",
          message:
            "Add our new return policy to the course. And what did customers struggle with this week?",
        })}
      </p>
      <p>
        {t({
          description: "In the drawn chat, the AI's answer about what customers struggled with.",
          message: "47 people asked how to fit a rack. No lesson covers it yet.",
        })}
      </p>
      <p>
        {t({
          description:
            "In the drawn chat, the AI says it suggested the change. Below it is the change.",
          message: "The policy is ready for you to read:",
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
            message: "Return any part within 60 days, with the receipt.",
          })}
        </ins>
      </div>
      <p className="brands-chat-approve">
        <FingerprintIcon aria-hidden="true" />
        {t({
          description: "On the drawn chat's button, which publishes the change.",
          message: "Approve",
        })}
      </p>
    </div>
  );
}

export function AIIdea() {
  const t = useExtracted();

  return (
    <IdeaField
      headline={t.rich({
        description:
          "On the companies' site: a company runs its page by asking its own AI, such as Claude or ChatGPT, and approves what it suggests. <em> marks the part on its own line.",
        message: "Ask your own AI. <em>You approve it.</em>",
        values: { em },
      })}
      lead={t({
        description: "Under “Ask your own AI. You approve it.”",
        message:
          "Run your page from Claude, ChatGPT, Grok or Cursor. They read and suggest, and nothing changes until you say so.",
      })}
      scene={
        <Scene height={620} phone={560}>
          <Chat />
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
