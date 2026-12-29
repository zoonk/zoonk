"use client";

import { type LanguageTodayView } from "@zoonk/core/view-models/language/language-view-contract";
import { MicIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../../_components/list-group";
import {
  Suggestion,
  SuggestionActions,
  SuggestionContent,
  SuggestionDescription,
  SuggestionHeader,
  SuggestionLine,
  SuggestionLinkAction,
  SuggestionSummary,
} from "../../_components/suggestion";

type Pronunciation = NonNullable<LanguageTodayView["pronunciation"]>;

export function PronunciationRow({
  href,
  pronunciation,
}: {
  href: string;
  pronunciation: Pronunciation;
}) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <ListRowLink href={href}>
      <ListRowLeading>
        <ListRowIcon>
          <MicIcon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>
          {t("{count, plural, one {Say # word again} other {Say # words again}}", {
            count: pronunciation.count,
          })}
        </ListRowTitle>
        <ListRowDescription className="truncate">
          {format.list(pronunciation.words, { type: "conjunction" })}
        </ListRowDescription>
      </ListRowContent>
    </ListRowLink>
  );
}

/** Today's notice when mispronounced words are due to be said again. */
export function PronunciationNotice({
  href,
  pronunciation,
}: {
  href: string;
  pronunciation: Pronunciation;
}) {
  const t = useExtracted();
  const format = useFormatter();

  const title = t("{count, plural, one {Say # word again} other {Say # words again}}", {
    count: pronunciation.count,
  });

  const action =
    pronunciation.count === 1
      ? t({
          description: "Button that opens the word to say aloud again; “it” is that word.",
          message: "Say it",
        })
      : t("Say them");

  return (
    <Suggestion label={title} mark={<MicIcon />}>
      <SuggestionLine>
        <SuggestionSummary>{title}</SuggestionSummary>
        <SuggestionLinkAction className="shrink-0" href={href} variant="outline">
          {action}
        </SuggestionLinkAction>
      </SuggestionLine>

      <SuggestionContent>
        <SuggestionHeader>{title}</SuggestionHeader>
        <SuggestionDescription>
          {format.list(pronunciation.words, { type: "conjunction" })}
        </SuggestionDescription>
        <SuggestionActions>
          <SuggestionLinkAction href={href} variant="outline">
            {action}
          </SuggestionLinkAction>
        </SuggestionActions>
      </SuggestionContent>
    </Suggestion>
  );
}
