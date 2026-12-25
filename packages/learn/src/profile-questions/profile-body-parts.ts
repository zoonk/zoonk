"use client";

import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { useExtracted } from "next-intl";
import { type ProfileDraft, toggleDeclined, toggleProfilePick } from "./profile-draft";

export type BodyProps = {
  draft: ProfileDraft;
  onChange: (draft: ProfileDraft) => void;
  question: ProfileQuestionView;
  readOnly?: boolean;
};

export type Picker = { decline: () => void; toggle: (id: string) => void };

export function usePicker({ draft, onChange, question }: BodyProps): Picker {
  return {
    decline: () => onChange(toggleDeclined(draft)),
    toggle: (id) => onChange(toggleProfilePick({ draft, id, question: question.id })),
  };
}

export function setText(props: BodyProps, text: string) {
  props.onChange({ ...props.draft, declined: false, text });
}

export function useDeclineLabel() {
  const t = useExtracted();

  return t("I’d rather not say");
}
