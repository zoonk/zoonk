"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { seeModelTextAction } from "@/lib/actions/required-actions";
import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Textarea } from "@zoonk/ui/components/textarea";
import { safeAsync } from "@zoonk/utils/error";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { MAX_NAME, type PartSheetProps } from "./part-sheet-contract";
import { PolicyFile } from "./policy-file";

const MAX_POLICY = 60_000;

type Policy = { language: SupportedLocale; title: string; words: string };
type Model = Policy & { url: string };

function PolicyFields({
  onChange,
  policy: { language, title, words },
}: {
  onChange: (changed: Partial<Policy>) => void;
  policy: Policy;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <>
      <Field>
        <FieldLabel htmlFor={`${id}-words`}>
          {t({
            description:
              "Label of the field where a company pastes the whole text of its policy, which people read and sign.",
            message: "Its words, all of them",
          })}
        </FieldLabel>
        <Textarea
          className="max-h-[40dvh] min-h-48"
          id={`${id}-words`}
          maxLength={MAX_POLICY}
          onChange={(event) => onChange({ words: event.target.value })}
          value={words}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-title`}>
          {t({ description: "Label of a field with a document's name.", message: "Its name" })}
        </FieldLabel>
        <Input
          id={`${id}-title`}
          maxLength={MAX_NAME}
          onChange={(event) => onChange({ title: event.target.value })}
          value={title}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-language`}>
          {t({
            description: "[language-label] Label over the language a text is in.",
            message: "Language",
          })}
        </FieldLabel>
        <NativeSelect
          id={`${id}-language`}
          onChange={(event) =>
            onChange({
              language: SUPPORTED_LOCALES.find((known) => known === event.target.value) ?? language,
            })
          }
          value={language}
        >
          {SUPPORTED_LOCALES.map((known) => (
            <NativeSelectOption key={known} value={known}>
              {LOCALE_LABELS[known]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </>
  );
}

function FromOfficial({ source, url }: { source: string; url: string }) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      {t({
        description:
          "Over a policy's text, filled in from a government's own model of it, with the company's name where it had a blank. A link to that model comes after it.",
        message: "Your names are in it already.",
      })}{" "}
      <a
        className="font-medium underline underline-offset-4"
        href={url}
        rel="noreferrer"
        target="_blank"
      >
        {source}
      </a>
    </p>
  );
}

/** Starts from the official text where there's one to copy, already filled in, or from the company's own. */
export function PolicySheet({
  busy,
  company,
  description,
  example,
  hasModel,
  label,
  later,
  onClose,
  onSave,
  part: { policy },
  source,
  trainingId,
}: PartSheetProps & {
  company: string;
  /** Its law names an official one, which may have a text to copy. */
  hasModel: boolean;
  source?: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const isNew = policy === null;
  const [isOwn, setIsOwn] = useState(!isNew || !hasModel);
  const [isLooking, setIsLooking] = useState(isNew && hasModel);
  const [model, setModel] = useState<Model | null>(null);

  const [own, setOwn] = useState<Policy>({
    language: SUPPORTED_LOCALES.find((known) => known === policy?.language) ?? locale,
    title: policy?.title ?? "",
    words: policy?.words ?? "",
  });

  const settle = useEffectEvent((found: Model | null) => {
    setModel(found);
    setIsLooking(false);

    if (!found) {
      setIsOwn(true);
    }
  });

  useEffect(() => {
    if (isLooking) {
      void safeAsync(() => seeModelTextAction({ company, trainingId })).then(({ data }) =>
        settle(data),
      );
    }
  }, [company, isLooking, trainingId]);

  const shown = isOwn ? own : model;

  const change = (changed: Partial<Policy>) =>
    isOwn
      ? setOwn((before) => ({ ...before, ...changed }))
      : setModel((before) => before && { ...before, ...changed });

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={!shown || shown.title.trim() === "" || shown.words.trim() === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() =>
        shown &&
        onSave({
          policy: {
            language: shown.language,
            title: shown.title.trim(),
            words: shown.words.trim(),
          },
        })
      }
      title={label}
    >
      {isLooking && (
        <>
          <Skeleton className="h-11 w-full rounded-lg" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </>
      )}
      {model && (
        <ChoiceChips>
          <ChoiceChip onPressedChange={() => setIsOwn(false)} pressed={!isOwn}>
            {t({
              description: "A choice: a company takes the policy a government wrote for everybody.",
              message: "The official one",
            })}
          </ChoiceChip>
          <ChoiceChip onPressedChange={() => setIsOwn(true)} pressed={isOwn}>
            {t({
              description: "A choice: a company brings the policy it has already.",
              message: "Your own",
            })}
          </ChoiceChip>
        </ChoiceChips>
      )}
      {!isOwn && model && source && <FromOfficial source={source} url={model.url} />}
      {isOwn && !model && example}
      {isOwn && <PolicyFile company={company} onRead={change} />}
      {shown && <PolicyFields onChange={change} policy={shown} />}
    </FactSheet>
  );
}
