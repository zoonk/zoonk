"use client";

import { FactSheet } from "@/components/company/fact-sheet";
import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { findAnswerersAction, saveLawPartAction } from "@/lib/actions/required-actions";
import { type saveLawPart } from "@zoonk/core/teams/required/set-up-laws";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { Textarea } from "@zoonk/ui/components/textarea";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type z } from "zod";
import { type Part, type PartRow } from "./part-words";
import { useWhyAsked } from "./use-why-asked";

const MAX_NAME = 120;
const MAX_WORDS = 4000;
const MAX_POLICY = 60_000;

type Said = Omit<z.input<typeof saveLawPart.input>, "trainingId">;

type SheetProps = {
  busy: boolean;
  /** Null while it can't be left for another day. */
  later: React.ReactNode;
  description?: string;
  label: string;
  onClose: () => void;
  onSave: (said: Said) => void;
  part: Part;
};

function PolicySheet({
  busy,
  description,
  label,
  later,
  onClose,
  onSave,
  part: { policy },
}: SheetProps) {
  const t = useExtracted();
  const id = useId();
  const locale = useAppLocale();
  const [title, setTitle] = useState(policy?.title ?? "");
  const [words, setWords] = useState(policy?.words ?? "");

  const [language, setLanguage] = useState<SupportedLocale>(
    SUPPORTED_LOCALES.find((known) => known === policy?.language) ?? locale,
  );

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={title.trim() === "" || words.trim() === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() => onSave({ policy: { language, title: title.trim(), words: words.trim() } })}
      title={label}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-title`}>
          {t({ description: "Label of a field with a document's name.", message: "Its name" })}
        </FieldLabel>
        <Input
          id={`${id}-title`}
          maxLength={MAX_NAME}
          onChange={(event) => setTitle(event.target.value)}
          value={title}
        />
      </Field>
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
          onChange={(event) => setWords(event.target.value)}
          value={words}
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
            setLanguage(SUPPORTED_LOCALES.find((known) => known === event.target.value) ?? language)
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
    </FactSheet>
  );
}

/** Who answers for the training, as Brazil's rules want on each certificate. */
function LeadSheet({
  busy,
  description,
  label,
  later,
  onClose,
  onSave,
  part: { technicalLead },
}: SheetProps) {
  const t = useExtracted();
  const id = useId();
  const [name, setName] = useState(technicalLead?.name ?? "");
  const [qualification, setQualification] = useState(technicalLead?.qualification ?? "");

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={name.trim() === "" || qualification.trim() === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() =>
        onSave({ technicalLead: { name: name.trim(), qualification: qualification.trim() } })
      }
      title={label}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>
          {t({ description: "[profile-or-buddy-name] A field: somebody's name.", message: "Name" })}
        </FieldLabel>
        <Input
          id={`${id}-name`}
          maxLength={MAX_NAME}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-qualification`}>
          {t({
            description:
              "Label of a field: what lets somebody answer for a safety training, such as an engineer's registration.",
            message: "Profession and registration",
          })}
        </FieldLabel>
        <Input
          id={`${id}-qualification`}
          maxLength={MAX_NAME}
          onChange={(event) => setQualification(event.target.value)}
          value={qualification}
        />
      </Field>
    </FactSheet>
  );
}

type WrittenId = Exclude<PartRow["id"], "answerer" | "otherAnswerer" | "policy" | "technicalLead">;

function WordsSheet({
  busy,
  description,
  id,
  label,
  later,
  onClose,
  onSave,
  part,
}: SheetProps & { id: WrittenId }) {
  const t = useExtracted();
  const field = useId();
  const before = part.words[id] ?? "";
  const [words, setWords] = useState(before);

  return (
    <FactSheet
      busy={busy}
      description={description}
      disabled={words.trim() === "" && before === ""}
      done={t("Save")}
      later={later}
      onClose={onClose}
      onDone={() => onSave({ words: { [id]: words.trim() } })}
      title={label}
    >
      <label className="sr-only" htmlFor={field}>
        {label}
      </label>
      <Textarea
        className="min-h-32"
        id={field}
        maxLength={MAX_WORDS}
        onChange={(event) => setWords(event.target.value)}
        value={words}
      />
    </FactSheet>
  );
}

export function PartSheet({
  company,
  isAsked = false,
  onClose,
  onLater,
  onSaved = onClose,
  part,
  row: { canWait, id, label },
  trainingId,
}: {
  company: string;
  /** On the way to giving the course, where nothing around it says what the answer is for. */
  isAsked?: boolean;
  onClose: () => void;
  onLater?: () => void;
  onSaved?: () => void;
  part: Part;
  row: PartRow;
  trainingId: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const whyAsked = useWhyAsked();

  const save = (said: Said) =>
    change(() => saveLawPartAction({ company, input: { ...said, trainingId } }), {
      onReady: onSaved,
      refusals: {
        samePerson: t({
          description: "Somebody picked one person for both places that answer questions.",
          message: "Pick two different people, so nobody has to ask the one it’s about.",
        }),
        stillNeeded: t({
          description: "Somebody emptied something a course that's being given needs.",
          message: "The course needs this while people take it. Change the words instead.",
        }),
      },
    });

  const later = onLater && (
    <Button disabled={pending} onClick={onLater} size="lg" type="button" variant="outline">
      {t({ description: "[button] Leaves a step for another day.", message: "Later" })}
    </Button>
  );

  if (id === "answerer" || id === "otherAnswerer") {
    return (
      <PersonPicker
        busy={pending}
        company={company}
        find={findAnswerersAction}
        later={later}
        onClose={onClose}
        onPick={(person) =>
          save(id === "answerer" ? { answererId: person.id } : { otherAnswererId: person.id })
        }
        title={label}
        withoutId={(id === "answerer" ? part.otherAnswerer : part.answerer)?.id}
      >
        {later && (
          <p className="text-muted-foreground text-sm">
            {t({
              description:
                "Over a list of people, to pick a second one who answers questions about a course. “The other” is the first one.",
              message: "For whoever can’t ask the other, since it may be about them.",
            })}
          </p>
        )}
      </PersonPicker>
    );
  }

  const sheet = {
    busy: pending,
    label,
    later,
    onClose,
    onSave: save,
    part,
    ...(isAsked && { description: whyAsked({ canWait, id }) }),
  };

  if (id === "policy") {
    return <PolicySheet {...sheet} />;
  }

  return id === "technicalLead" ? <LeadSheet {...sheet} /> : <WordsSheet {...sheet} id={id} />;
}
