import { getStartHref } from "@/lib/start-path";
import { READY_SITUATIONS, getReadyPage } from "@zoonk/core/practice/ready/ready-situations";
import { getGround } from "@zoonk/learn/_components/ground";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { useExtracted } from "next-intl";
import { READY_LOOKS } from "./look/face/ready-looks";
import { PracticeBubble, PracticeFace } from "./look/practice-face";

type ReadyId = keyof typeof READY_LOOKS;

function isReadyId(id: string): id is ReadyId {
  return Object.hasOwn(READY_LOOKS, id);
}

/** What each says first and who they are, in the page's language: a practice itself is in fewer. */
function usePeopleWords(): Record<ReadyId, { says: string; who: string }> {
  const t = useExtracted("practicePeople");

  return {
    "first-call": {
      says: t("I have a patient in a minute."),
      who: t("Grace, who doesn’t know you"),
    },
    "hard-feedback": { says: t("Hi. You wanted to talk?"), who: t("Lina, on your team") },
    "no-to-a-raise": {
      says: t("Did you get to look at what I asked?"),
      who: t("Omar, who wants a raise"),
    },
    "refund-after-45-days": {
      says: t("I bought it 45 days ago. I want my money back."),
      who: t("Tom, a customer"),
    },
    "sofa-arrived-torn": {
      says: t("Your driver just left me a sofa with a ripped corner."),
      who: t("Diane, a customer"),
    },
    "strangers-address": {
      says: t("I just need the address on that order."),
      who: t("Jo, or is it?"),
    },
    "told-about-harassment": {
      says: t("Can I tell you something, just between us?"),
      who: t("Nora, on your team"),
    },
    "too-expensive": {
      says: t("Twenty percent off, or I go with the other shop."),
      who: t("Helen, a buyer"),
    },
  };
}

/** Somebody to answer, and a press opens their chat before any account. */
export function PracticePeople() {
  const t = useExtracted();
  const locale = useAppLocale();
  const words = usePeopleWords();
  const ground = getGround("conversation");

  return (
    <Field tone="paper">
      <div className="st-wrap st-room">
        <Headline>
          {t.rich({
            description:
              "Over eight invented people, each with the first thing they say. A press answers one of them. <em> marks the part on its own line.",
            message: "Pick one. <em>Answer right here.</em>",
            values: { em },
          })}
        </Headline>
        <ul className="teams-people-wall">
          {READY_SITUATIONS.flatMap((ready) => {
            const { page } = getReadyPage(ready, locale);

            return isReadyId(ready.id) ? (
              <li key={ready.id}>
                <a
                  className={ground.className}
                  href={getStartHref({ locale, need: page.title })}
                  rel="nofollow"
                  style={ground.style}
                >
                  <PracticeBubble>{words[ready.id].says}</PracticeBubble>
                  <PracticeFace
                    look={READY_LOOKS[ready.id]}
                    mood={page.starts}
                    person={page.person}
                    size="58cqw"
                  />
                  <span>{words[ready.id].who}</span>
                </a>
              </li>
            ) : (
              []
            );
          })}
        </ul>
      </div>
    </Field>
  );
}
