"use client";

import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "../../_components/list-group";
import {
  type CountryChoice,
  type CountryName,
  type SuggestedCountry,
} from "../../country/country-choice";
import { CountryPicker } from "../../country/country-picker";
import { type Choice, ChoiceList } from "../choice-list";
import { type OnboardingAnswer } from "../onboarding-actions";
import { StepForm } from "./step-form";

/** A country picked from the full list comes back as the first row, so the pick stays in view. */
function getRows({
  defaultCountry,
  other,
  suggested,
}: {
  defaultCountry: CountryName | null;
  other: CountryChoice | null;
  suggested: readonly SuggestedCountry[];
}): CountryChoice[] {
  const listed: CountryChoice[] = [...suggested];

  if (listed.length === 0 && defaultCountry) {
    listed.push(defaultCountry);
  }

  return other && !listed.some((country) => country.code === other.code)
    ? [other, ...listed]
    : listed;
}

/**
 * Continue confirms the pick: a mis-tap would start a course about the wrong country. Skip uses the
 * language's own country and is never asked again. An exam has no Skip: another country's exam of
 * the same name is another exam, so its plan can't start without it.
 */
export function CountryStep({
  defaultCountry,
  exam,
  language,
  onAnswer,
  pending,
  picked: initialCountry,
  subject,
  suggested,
}: {
  defaultCountry: CountryName | null;
  /** Another country's exam of the same name is another exam, so the question is whose it is. */
  exam: boolean;
  language: string;
  onAnswer: (input: OnboardingAnswer) => void;
  pending: boolean;
  picked: CountryChoice | null;
  subject: string;
  suggested: readonly SuggestedCountry[];
}) {
  const t = useExtracted();
  const [other, setOther] = useState(initialCountry);
  const [code, setCode] = useState(initialCountry?.code ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const pickedInPicker = useRef(false);
  const rows = getRows({ defaultCountry, other, suggested });
  const picked = rows.find((country) => country.code === code) ?? null;

  const choices: Choice<string>[] = rows.map((country) => ({
    label: country.name,
    value: country.code,
  }));

  return (
    <StepForm
      canContinue={picked !== null}
      description={exam ? undefined : t("We use it for examples, money and units in your lessons.")}
      onContinue={() => picked && onAnswer({ country: picked.code, question: "contentCountry" })}
      onSkip={exam ? undefined : () => onAnswer({ country: null, question: "contentCountry" })}
      reason={
        exam
          ? t("The same exam differs from country to country, so I need yours to build your plan.")
          : undefined
      }
      pending={pending}
      subject={subject}
      title={
        exam ? t("Which country’s exam is it?") : t("Which country should your lessons be about?")
      }
    >
      <ListGroup>
        <div className="contents" ref={listRef}>
          <ChoiceList
            choices={choices}
            label={t("Country")}
            onChange={setCode}
            readOnly={pending}
            value={code}
          />
        </div>

        <ListRowButton
          aria-haspopup="dialog"
          disabled={pending}
          onClick={() => setPickerOpen(true)}
        >
          {/* Lines its name up with the countries', which start after their number keys. */}
          <span aria-hidden="true" className="hidden w-5 shrink-0 pointer-fine:block" />
          <ListRowContent>
            <ListRowTitle>{t("Another country")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>

      <CountryPicker
        // A country picked here becomes the list's checked row; focusing it says which one it is.
        finalFocus={() => {
          const fromPicker = pickedInPicker.current;
          pickedInPicker.current = false;

          return (
            (fromPicker &&
              listRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')) ||
            true
          );
        }}
        language={language}
        onOpenChange={setPickerOpen}
        onPick={(country) => {
          pickedInPicker.current = true;
          setOther(country);
          setCode(country.code);
          setPickerOpen(false);
        }}
        open={pickerOpen}
        suggested={suggested}
        title={t("Country")}
        value={code}
      />
    </StepForm>
  );
}
