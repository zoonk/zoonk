"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useExtracted } from "next-intl";
import { usePromptAudio } from "../player-audio-context";
import { PlayerReadScene, PlayerReadSceneStack } from "./player-read-scene";
import { PromptAudioInline } from "./prompt-audio-button";

type AlphabetContent = ReturnType<typeof getAlphabetContent>;
type AlphabetForm = AlphabetContent["forms"][number];

function getAlphabetContent(step: SerializedStep) {
  return parseStepContent("alphabet", step.content);
}

function AlphabetSymbol({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-readout text-5xl">
      <bdi>{children}</bdi>
    </p>
  );
}

function AlphabetReading({
  pronunciation,
  readingAid,
}: {
  pronunciation: string;
  readingAid: string;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-1">
      <dl>
        <dt className="text-muted-foreground text-xs font-medium">{t("In Latin letters")}</dt>
        <dd className="text-foreground text-xl font-medium">
          <bdi>{readingAid}</bdi>
        </dd>
      </dl>
      <p className="text-muted-foreground text-sm">{pronunciation}</p>
    </div>
  );
}

function AlphabetForms({ forms }: { forms: AlphabetForm[] }) {
  if (forms.length === 0) {
    return null;
  }

  return (
    <dl className="border-border grid w-full grid-cols-2 gap-x-6 gap-y-4 border-y py-4 sm:grid-cols-4">
      {forms.map((form) => (
        <div className="flex min-w-0 flex-col gap-1" key={`${form.label}-${form.symbol}`}>
          <dt className="text-muted-foreground text-xs font-medium">{form.label}</dt>
          <dd className="text-2xl font-medium">
            <bdi>{form.symbol}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}

const HIRAGANA = /^\p{Script=Hiragana}+$/u;
const KATAKANA = /^\p{Script=Katakana}+$/u;

export function AlphabetStep({ step }: { step: SerializedStep }) {
  const t = useExtracted();
  const audio = usePromptAudio();
  const content = getAlphabetContent(step);

  const script =
    (HIRAGANA.test(content.symbol) && t("Hiragana")) ||
    (KATAKANA.test(content.symbol) && t("Katakana"));

  return (
    <PlayerReadScene className="w-full">
      <div
        aria-label={`${t({
          description: "[alphabet-step] A lesson step that teaches one letter of an alphabet.",
          id: "alphabetStep",
          message: "Alphabet",
        })}: ${content.symbol}`}
        className="flex w-full flex-col gap-6"
        role="region"
      >
        <PlayerReadSceneStack className="gap-3">
          {script && <p className="text-muted-foreground text-xs font-medium">{script}</p>}
          <div className="flex items-center gap-2">
            <AlphabetSymbol>{content.symbol}</AlphabetSymbol>
            {audio && <PromptAudioInline audio={audio} />}
          </div>
          <AlphabetReading pronunciation={content.pronunciation} readingAid={content.readingAid} />
        </PlayerReadSceneStack>

        <AlphabetForms forms={content.forms} />
      </div>
    </PlayerReadScene>
  );
}
