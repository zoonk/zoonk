import { askToTalkAction } from "@/lib/talk-action";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { SiteForm } from "./site-form";

/** Where a page's links to the form go. */
export const TALK_HREF = "#talk";

export async function getFormWords() {
  const t = await getExtracted();

  return {
    done: t("Thank you. We’ll write to you soon."),
    failed: t("It wasn’t sent. Try again."),
    submit: t({ description: "Sends what a visitor wrote to Zoonk's team.", message: "Send" }),
  };
}

/** Whoever buys by talking to us: a town, or a school that needs a contract or a price of its own. */
async function TalkForm({ who }: { who: string }) {
  const [t, words] = await Promise.all([getExtracted(), getFormWords()]);

  return (
    <SiteForm
      action={askToTalkAction}
      fields={[
        { autoComplete: "organization", label: who, name: "network", required: true, wide: true },
        { autoComplete: "name", label: t("Your name"), name: "name", required: true },
        {
          autoComplete: "organization-title",
          label: t({
            description:
              "A field for a school or a town: the person's job there. It can stay empty.",
            message: "What you do there (optional)",
          }),
          name: "role",
        },
        { autoComplete: "email", kind: "email", label: t("Email"), name: "email", required: true },
        { autoComplete: "tel", kind: "tel", label: t("Phone (optional)"), name: "phone" },
        {
          hint: t({
            description: "An example in an empty field where a school or a town writes to us.",
            message: "About 3,000 students. We want to start in February.",
          }),
          kind: "long",
          label: t({
            description: "A field for anything else a school or a town wants to say.",
            message: "What you need (optional)",
          }),
          name: "words",
          wide: true,
        },
      ]}
      words={words}
    />
  );
}

/** The last thing on a page whose action is to talk: its own line over the form. */
export function TalkField({ title, who }: { title: ReactNode; who: string }) {
  return (
    <Field aria-labelledby="closing-title" id={TALK_HREF.slice(1)} tone="violet">
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline id="closing-title" size="wide">
          {title}
        </Headline>
        <div className="mt-10">
          <TalkForm who={who} />
        </div>
      </div>
    </Field>
  );
}
