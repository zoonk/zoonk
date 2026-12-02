import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { VerdictBarFix, VerdictBarStruck } from "@zoonk/learn/_components/verdict-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronRightIcon, MicIcon, SparkleIcon, StarIcon, Volume2Icon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { ExampleDayCard } from "../example-card";
import { getLanguageDay } from "../language-day";
import { EmptyReply, Wave } from "./drawing-kit";
import { Mono, SceneBody, SceneCard, SceneRow, SceneRows, TodoMark } from "./scene-kit";

/**
 * The words a learner meets, in the language they learn: Spanish for a page whose example moves to
 * Mexico City, English for one that moves to London. Only the meanings are in the page's language.
 */
export async function getLanguageWords() {
  const [t, { move }] = await Promise.all([getExtracted(), getExampleSet()]);
  const spanish = move === "mexico-city";

  return {
    call: spanish
      ? { name: "Lucía", said: "“Puedo mudarme el primero de marzo.”", words: "alquiler, depósito" }
      : {
          name: "Mr. Hughes",
          said: "“I can move in on the first of March.”",
          words: "landlord, deposit",
        },
    cards: [
      { meaning: t("apple"), word: spanish ? "la manzana" : "the apple" },
      { meaning: t("cat"), word: spanish ? "el gato" : "the cat" },
      { meaning: t("library"), word: spanish ? "la biblioteca" : "the library" },
    ],
    heard: spanish ? { heard: "pero", meant: "perro" } : { heard: "sink", meant: "think" },
    language: spanish ? "es" : "en",
    question: spanish
      ? "¿Para cuándo necesita el departamento?"
      : "When would you like to move in?",
    slip: spanish
      ? { after: "panes", before: "pan", end: ", por favor.", start: "Quiero dos " }
      : { after: "coffees", before: "coffee", end: ", please.", start: "Two " },
    words: spanish
      ? [
          { meaning: t("rent"), word: "el alquiler" },
          { meaning: t("deposit"), word: "el depósito" },
        ]
      : [
          { meaning: t("rent"), word: "the rent" },
          { meaning: t("deposit"), word: "the deposit" },
        ],
  };
}

/** A question someone asks out loud, and the reply nobody has. */
export async function SpokenQuestion() {
  const { language, question } = await getLanguageWords();

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-muted flex max-w-[88%] flex-col gap-3 self-start rounded-3xl rounded-bl-md px-5 py-4 sm:px-6 sm:py-5">
        <Wave />
        <span
          className="text-xl leading-7 font-semibold tracking-[-0.02em] sm:text-[1.75rem] sm:leading-9"
          lang={language}
        >
          {question}
        </span>
      </div>
      <EmptyReply />
    </div>
  );
}

export async function LanguageDayScene() {
  const { name, steps } = await getLanguageDay();
  return <ExampleDayCard steps={steps} title={name} />;
}

function Stars({ count }: { count: number }) {
  return (
    <span className="flex gap-1">
      {[1, 2, 3].map((star) => (
        <StarIcon
          aria-hidden="true"
          className={cn(
            "size-7",
            star <= count ? "text-success fill-success" : "text-surface-3 fill-surface-3",
          )}
          key={star}
        />
      ))}
    </span>
  );
}

/** A practice call: who you talk to, what the call is for, help at hand, and how it went. */
/** One thing the call is for, ticked once it's been said. */
function CallGoal({ children, done = false }: { children: ReactNode; done?: boolean }) {
  return (
    <li
      className={cn(
        "flex min-h-9 items-center gap-3 text-sm",
        done ? "text-muted-foreground" : "font-medium",
      )}
    >
      <span className="flex w-4 justify-center">{done ? <DoneMark /> : <TodoMark />}</span>
      {children}
    </li>
  );
}

export async function CallScene() {
  const [t, { call }] = await Promise.all([getExtracted(), getLanguageWords()]);

  return (
    <div className="flex flex-col gap-4">
      <SceneCard>
        <SceneBody>
          <div className="flex items-center gap-3">
            <span className="bg-kind-conversation/15 text-kind-conversation flex size-11 shrink-0 items-center justify-center rounded-full text-base font-semibold">
              {call.name.slice(0, 1)}
            </span>
            <span className="min-w-0 grow">
              <span className="block text-base leading-5 font-semibold">{call.name}</span>
              <span className="text-muted-foreground block text-sm">
                {t({ description: "A character's role in a practice call.", message: "Landlord" })}
              </span>
            </span>
          </div>
          <div className="mt-5 flex justify-center">
            <Wave className="h-9 w-24" tone="text-kind-conversation" />
          </div>
          <ul className="mt-4 flex flex-col border-t pt-3">
            <CallGoal done>{t("Say when you can move in")}</CallGoal>
            <CallGoal>{t("Ask what the rent includes")}</CallGoal>
            <CallGoal>{t("Ask about the deposit")}</CallGoal>
          </ul>
          <div className="mt-4 flex items-center gap-2">
            <span className="border-input inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium">
              {t("Phrases you can use")}
            </span>
            <span className="border-input inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium">
              {t("Help")}
            </span>
            <span className="bg-primary text-primary-foreground ms-auto flex size-11 items-center justify-center rounded-full">
              <MicIcon aria-hidden="true" className="size-5" />
            </span>
          </div>
        </SceneBody>
      </SceneCard>

      <SceneCard>
        <SceneBody className="pb-3">
          <div className="flex items-center justify-between gap-3">
            <Stars count={2} />
            <Mono>{t("2 of 3 stars")}</Mono>
          </div>
          <SceneRows className="mt-3">
            <SceneRow lead={<DoneMark className="size-3.5" />}>
              <b className="font-semibold">{t("Said well:")}</b>{" "}
              <span className="font-normal">{call.said}</span>
            </SceneRow>
            <SceneRow
              lead={<Volume2Icon aria-hidden="true" className="text-muted-foreground size-3.5" />}
            >
              <b className="font-semibold">{t("Words to practice saying:")}</b>{" "}
              <span className="font-normal">{call.words}</span>
            </SceneRow>
          </SceneRows>
        </SceneBody>
      </SceneCard>
    </div>
  );
}

/** A slip marked on the exact word, the rule behind it, and a sound to say again. */
export async function SlipAndRule() {
  const [t, { heard, slip }] = await Promise.all([getExtracted(), getLanguageWords()]);

  return (
    <SceneCard>
      <SceneBody className="pb-5">
        <p className="text-muted-foreground text-sm">{t("Ask for two of them.")}</p>
        <p className="mt-2 text-lg leading-7 font-semibold">
          {slip.start}
          <VerdictBarStruck>{slip.before}</VerdictBarStruck>{" "}
          <VerdictBarFix>{slip.after}</VerdictBarFix>
          {slip.end}
        </p>
        <p className="mt-1.5 text-base leading-6">
          {t("After a number above one, the noun is plural.")}
        </p>
      </SceneBody>
      <SceneRows className="border-t px-5 sm:px-6">
        <SceneRow
          lead={<SparkleIcon aria-hidden="true" className="text-warning size-4" />}
          trail={
            <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
              {t("See the rule")}
              <ChevronRightIcon aria-hidden="true" className="size-4" />
            </span>
          }
        >
          {t("A pattern: plurals after numbers")}
        </SceneRow>
        <SceneRow
          lead={<Volume2Icon aria-hidden="true" className="text-muted-foreground size-4" />}
          trail={
            <span className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
              {t({
                description:
                  "Asks to say a word again; {word} is the word, in the language being learned.",
                message: "Say “{word}” again",
                values: { word: heard.meant },
              })}
              <MicIcon aria-hidden="true" className="size-3.5" />
            </span>
          }
        >
          {t({
            description:
              "What speech recognition heard; {word} is a word in the language being learned.",
            message: "We heard “{word}”",
            values: { word: heard.heard },
          })}
        </SceneRow>
      </SceneRows>
    </SceneCard>
  );
}
