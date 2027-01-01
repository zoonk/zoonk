import { type seeSituationPage } from "@zoonk/core/practice/situations";
import { type StickerName } from "@zoonk/learn/stickers/stickers";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type Situation = z.output<typeof seeSituationPage.output>;
export type ScriptPage = Situation["page"];
type Problem = NonNullable<Situation["test"]>["problems"][number];

/** One thing to type, with how the page is once it's typed. */
export type ScriptField = {
  /** Null when the words don't fit the page. */
  change: (words: string, page: ScriptPage) => ScriptPage | null;
  label: string;
  read: (page: ScriptPage) => string;
};

/** One card of the script, pressed to change what's on it. */
export type ScriptPart = {
  fields: readonly ScriptField[];
  key: string;
  /** What the test of it may find wrong here. */
  problem?: Problem;
  sticker?: StickerName;
  title: string;
};

function toLines(words: string): string[] {
  return words
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Everything somebody to practice with is made of: what they say first, what happened, and the cards beside them. */
export function useScript({ person, secrets }: ScriptPage) {
  const t = useExtracted();
  const name = getFirstName(person.name);

  const toPart = (
    part: Omit<ScriptPart, "fields">,
    field: Omit<ScriptField, "label">,
  ): ScriptPart => ({ ...part, fields: [{ ...field, label: part.title }] });

  const secretTitle = t({
    description:
      "On the page of a conversation people practice: what the invented person keeps to themselves, which is another reason each time. {name} is them, such as Diane.",
    message: "What {name} doesn’t say",
    values: { name },
  });

  return {
    parts: [
      toPart(
        {
          key: "offer",
          problem: "tooHard",
          sticker: "handshake",
          title: t({
            description:
              "On the page of a conversation people practice: what they can truly offer or say in it.",
            message: "What they may offer",
          }),
        },
        { change: (offer, page) => ({ ...page, offer }), read: ({ offer }) => offer },
      ),
      toPart(
        {
          key: "wants",
          problem: "saysLimit",
          sticker: "heart shape",
          title: t({
            description:
              "On the page of a conversation people practice: what the invented person wants. {name} is them, such as Diane.",
            message: "What {name} wants",
            values: { name },
          }),
        },
        { change: (wants, page) => ({ ...page, wants }), read: ({ wants }) => wants },
      ),
      toPart(
        {
          key: "worse",
          problem: "neverLeaves",
          sticker: "lightning bolt",
          title: t("What makes it worse"),
        },
        {
          change: (words, page) => ({ ...page, worse: toLines(words) }),
          read: ({ worse }) => worse.join("\n"),
        },
      ),
      toPart(
        {
          key: "goals",
          sticker: "flag",
          title: t({
            description: "Title over three things whoever practices should do.",
            message: "What good looks like",
          }),
        },
        {
          change: (words, page) => {
            const goals = toLines(words);
            return goals.length === page.goals.length ? { ...page, goals } : null;
          },
          read: ({ goals }) => goals.join("\n"),
        },
      ),
    ],
    says: toPart(
      {
        key: "opening",
        title: t({
          description: "Label over the opening line of the person somebody practices with.",
          message: "The first thing they say",
        }),
      },
      { change: (opening, page) => ({ ...page, opening }), read: ({ opening }) => opening },
    ),
    secretTitle,
    secrets: secrets.map((_, index): ScriptPart => {
      const toField = (label: string, which: "hides" | "limit"): ScriptField => ({
        change: (words, page) => ({
          ...page,
          secrets: page.secrets.map((secret, at) =>
            at === index ? { ...secret, [which]: words } : secret,
          ),
        }),
        label,
        read: (page) => page.secrets[index]?.[which] ?? "",
      });

      return {
        fields: [
          toField(
            t({
              description: "Label over a secret of the person somebody practices with.",
              message: "They won’t say it unless somebody asks",
            }),
            "hides",
          ),
          toField(
            t({
              description:
                "Label over the least the person somebody practices with accepts, such as a day or an amount.",
              message: "The least they’ll accept",
            }),
            "limit",
          ),
        ],
        key: `secret-${index}`,
        problem: "tooEasy",
        title: secretTitle,
      };
    }),
    story: toPart(
      {
        key: "story",
        title: t({
          description:
            "[story-label] Over the story of a situation people practice, such as a sofa that arrived torn.",
          id: "situationStory",
          message: "What happened",
        }),
      },
      { change: (story, page) => ({ ...page, story }), read: ({ story }) => story },
    ),
  };
}
