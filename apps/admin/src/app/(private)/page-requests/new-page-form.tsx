"use client";

import { CopyLinkButton } from "@/components/copy-link-button";
import { LANGUAGE_FILTER_OPTIONS } from "@/lib/language-filter";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { Button } from "@zoonk/ui/components/button";
import { DrawerClose, DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { Field, FieldContent, FieldGroup, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { ANY_COUNTRY, getCountryChoices, getLanguageCountry } from "@zoonk/utils/countries";
import { ExternalLinkIcon } from "lucide-react";
import { type SubmitEvent, startTransition, useState } from "react";
import { type FoundPage, requestPageAction } from "./_actions/request-page";

export type PageKind = "course" | "exam";

export type PageDraft = {
  country: string | null;
  language: string;
  name: string;
  noticeUrl?: string | null;
};

const COUNTRIES = [
  { code: ANY_COUNTRY, name: "The same everywhere" },
  ...getCountryChoices({ userLanguage: "en" }),
];

const FIRST_LANGUAGE = "en";

function toCountry(language: string): string {
  return getLanguageCountry(language) ?? ANY_COUNTRY;
}

type PageFields = { country: string; language: string; name: string; noticeUrl: string };

function LanguageField({ onChange, value }: { onChange: (value: string) => void; value: string }) {
  return (
    <FieldContent>
      <FieldLabel htmlFor="page-language">Language</FieldLabel>
      <NativeSelect
        className="w-full"
        id="page-language"
        name="language"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {LANGUAGE_FILTER_OPTIONS.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FieldContent>
  );
}

function CountryField({ onChange, value }: { onChange: (value: string) => void; value: string }) {
  return (
    <FieldContent>
      <FieldLabel htmlFor="page-country">Country</FieldLabel>
      <NativeSelect
        className="w-full"
        id="page-country"
        name="country"
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        {COUNTRIES.map((option) => (
          <NativeSelectOption key={option.code} value={option.code}>
            {option.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </FieldContent>
  );
}

function PageFieldGroup({
  fields,
  kind,
  onChange,
}: {
  fields: PageFields;
  kind: PageKind;
  onChange: (changed: Partial<PageFields>) => void;
}) {
  const isExam = kind === "exam";

  return (
    <FieldGroup>
      <Field>
        <FieldContent>
          <FieldLabel htmlFor="page-name">{isExam ? "Exam" : "Course"}</FieldLabel>
          <Input
            autoComplete="off"
            id="page-name"
            maxLength={120}
            name="name"
            onChange={(event) => onChange({ name: event.target.value })}
            placeholder={isExam ? "Concurso da Receita Federal" : "Physics"}
            required
            value={fields.name}
          />
        </FieldContent>
      </Field>

      <div className="grid gap-x-4 gap-y-7 sm:grid-cols-2">
        <Field>
          <LanguageField
            onChange={(language) => onChange({ country: toCountry(language), language })}
            value={fields.language}
          />
        </Field>

        {isExam && (
          <Field>
            <CountryField onChange={(country) => onChange({ country })} value={fields.country} />
          </Field>
        )}
      </div>

      {isExam && (
        <Field>
          <FieldContent>
            <FieldLabel htmlFor="page-notice">Link to its official notice (optional)</FieldLabel>
            <Input
              autoComplete="off"
              id="page-notice"
              name="noticeUrl"
              onChange={(event) => onChange({ noticeUrl: event.target.value })}
              placeholder="https://"
              type="url"
              value={fields.noticeUrl}
            />
          </FieldContent>
        </Field>
      )}
    </FieldGroup>
  );
}

function toFields(draft: PageDraft | undefined): PageFields {
  const language = draft?.language ?? FIRST_LANGUAGE;

  return {
    country: draft?.country ?? toCountry(language),
    language,
    name: draft?.name ?? "",
    noticeUrl: draft?.noticeUrl ?? "",
  };
}

/** What's already there says whether it's worth finishing before anyone is sent to it. */
function getFoundState(missing: FoundPage["missing"]): string {
  if (missing === "lessons") {
    return "Already here, first lessons not written";
  }

  return missing ? "Already here, not finished" : "Already here";
}

type FormState = AdminActionState & { found: FoundPage | null };

/** What's already there, where the button was about to make it again. */
function FoundPageRow({ page }: { page: FoundPage }) {
  return (
    <div
      className="bg-muted mt-4 flex items-center justify-between gap-3 rounded-lg px-3 py-2.5"
      role="status"
    >
      <span className="min-w-0">
        <span className="block font-medium text-balance wrap-break-word">{page.title}</span>
        <span className="text-muted-foreground block text-xs">{getFoundState(page.missing)}</span>
      </span>
      {page.link && <CopyLinkButton link={page.link} name={page.title} />}
    </div>
  );
}

function OpenPageButton({ isMain, link }: { isMain: boolean; link: string }) {
  return (
    <Button
      icon={<ExternalLinkIcon aria-hidden="true" />}
      nativeButton={false}
      render={<a href={link} rel="noreferrer" target="_blank" />}
      size="lg"
      variant={isMain ? "default" : "outline"}
    >
      Open page
    </Button>
  );
}

/**
 * Asks for the page. One that's already there takes the place of making it: staff open it, copy its
 * link, or finish what it's missing. What they typed stays until they change it.
 */
export function NewPageForm({
  draft,
  kind,
  onDone,
}: {
  draft?: PageDraft;
  kind: PageKind;
  onDone: () => void;
}) {
  const [fields, setFields] = useState(() => toFields(draft));
  const [answered, setAnswered] = useState<PageFields | null>(null);

  const [state, send, isSending] = useAdminActionState<FormState>({
    action: async (previous, formData) => {
      const { error, found } = await submitWithPasskey(requestPageAction, formData);
      return { error, found, submissionId: previous.submissionId + 1 };
    },
    initialState: { error: null, found: null, submissionId: 0 },
    onSuccess: ({ found }) => {
      setAnswered(fields);

      if (!found) {
        showSuccessToast("Making it. This takes a few minutes.");
        onDone();
      }
    },
    report: "inline",
  });

  const found = answered === fields ? state.found : null;

  // Sent by hand: after a form's own action, React puts its selects back on their first option, and
  // finishing what was found would then ask for another page.
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => send(formData));
  };

  return (
    <form className="contents" onSubmit={submit}>
      <input name="kind" type="hidden" value={kind} />
      {found && <input name="finish" type="hidden" value="1" />}

      <DrawerContent className="flex flex-col gap-3 pt-2">
        <PageFieldGroup
          fields={fields}
          kind={kind}
          onChange={(changed) => setFields((current) => ({ ...current, ...changed }))}
        />

        {found && <FoundPageRow page={found} />}

        {/* Always a line tall, so the sheet doesn't grow when the page can't be made. */}
        <p
          aria-live="polite"
          className="text-destructive-text min-h-4 text-xs"
          key={state.submissionId}
        >
          {state.error}
        </p>
      </DrawerContent>

      <DrawerFooter>
        {found?.link ? (
          <OpenPageButton isMain={found.missing === null} link={found.link} />
        ) : (
          <DrawerClose
            render={
              <Button size="lg" variant="outline">
                Cancel
              </Button>
            }
          />
        )}
        {found?.missing !== null && (
          <EnterButton busy={isSending} type="submit">
            {found ? "Finish the page" : "Make the page"}
          </EnterButton>
        )}
      </DrawerFooter>
    </form>
  );
}
