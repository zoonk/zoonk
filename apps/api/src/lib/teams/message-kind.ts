import {
  type TeamsMessageFacts,
  type TeamsMessageKind,
} from "@zoonk/core/teams/messages/message-facts";

export type MessageWords = {
  action: { label: string; path: string };
  lines: string[];
  /** Under the button, small. */
  note?: string;
  subject: string;
  /** The subject when it says enough. */
  title?: string;
};

export type Written<Kind extends TeamsMessageKind> = {
  company: { address: string; name: string };
  facts: TeamsMessageFacts[Kind];
  locale: string;
  personName: string;
};
