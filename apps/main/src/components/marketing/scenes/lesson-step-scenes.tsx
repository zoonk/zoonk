import { ProductWindow } from "@/components/public/product-window";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { getMinutesFormatter } from "@/lib/public/public-labels";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { Mono, SceneBar, SceneBody } from "./scene-kit";

const STEP_MINUTES = 4;

async function LessonStepCard({
  lang,
  options,
  picked,
  question,
  quote,
}: {
  lang?: string;
  options: readonly string[];
  picked: string;
  question: string;
  quote?: string;
}) {
  const [t, minutes] = await Promise.all([getExtracted("marketing"), getMinutesFormatter()]);

  return (
    <ProductWindow>
      <SceneBody>
        <div className="flex items-center gap-3">
          <span className="grow">
            <SceneBar share={0.45} />
          </span>
          <Mono>{minutes(STEP_MINUTES)}</Mono>
        </div>
        <p className="mt-6 text-lg leading-6 font-semibold tracking-[-0.02em]">{question}</p>
        {quote && (
          <p className="text-muted-foreground mt-2 text-base" lang={lang}>
            {quote}
          </p>
        )}
        <ul className="mt-4 grid grid-cols-3 gap-2" lang={lang}>
          {options.map((option) => (
            <li
              className={cn(
                // A phrase can break inside a narrow option; it may not run past its border.
                "flex min-h-12 items-center justify-center rounded-xl border px-2 py-1.5 text-center text-sm font-medium [word-break:normal]",
                option === picked && "border-foreground ring-foreground ring-1",
              )}
              key={option}
            >
              {option}
            </li>
          ))}
        </ul>
        <span className="ring-input text-foreground mt-5 flex h-11 items-center justify-center rounded-lg text-sm font-medium ring-1 ring-inset">
          {t("Check")}
        </span>
      </SceneBody>
    </ProductWindow>
  );
}

export async function LessonStep() {
  const t = await getExtracted("marketing");

  return (
    <LessonStepCard
      options={["0.1", "1.1", "10"]}
      picked="1.1"
      question={t("A price goes up 10%. What do you multiply it by?")}
    />
  );
}

export async function QuantumLessonStep() {
  const t = await getExtracted("marketing");
  const wave = t("A wave");

  return (
    <LessonStepCard
      options={[wave, t("A particle"), t("Neither")]}
      picked={wave}
      question={t("Light through two slits makes stripes on a wall. What is it acting like?")}
    />
  );
}

export async function BusinessLessonStep() {
  const t = await getExtracted("marketing");
  const who = t("Who you asked");

  return (
    <LessonStepCard
      options={[t("The price"), who, t("The logo")]}
      picked={who}
      question={t("Nobody answered your first offer. What do you check first?")}
    />
  );
}

/** The sentence and its choices are in the language the example learns, like the rest of its drawings. */
export async function LanguageLessonStep() {
  const [t, { move }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);
  const spanish = move === "mexico-city";

  return (
    <LessonStepCard
      lang={spanish ? "es" : "en"}
      options={spanish ? ["es", "está", "son"] : ["have", "has", "am"]}
      picked={spanish ? "es" : "have"}
      question={t("Which word fits?")}
      quote={spanish ? "Mi casa ___ grande." : "I ___ lived here for two years."}
    />
  );
}
