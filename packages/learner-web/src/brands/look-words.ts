import "server-only";
import { type ReviewWords } from "@zoonk/review/review-words";
import { getExtracted } from "next-intl/server";

/** For a change of what a company's page wears. */
export async function getLookWords(): Promise<ReviewWords["look"]> {
  const t = await getExtracted();

  return {
    action: t("Continue"),
    after: t({
      description: "Over how a company's page will look, above how it looks now.",
      message: "New",
    }),
    before: t({ description: "Over how a company's page looked.", message: "Before" }),
    dark: t({
      description:
        "Turns to the colors a company's page has on devices in dark mode, to see and change them.",
      message: "Dark mode colors",
    }),
    faces: {
      mono: t({
        description: "[typeface] Letters that are all as wide, like a typewriter's.",
        message: "Typewriter",
      }),
      sans: t({ description: "[typeface] Simple letters, like most screens.", message: "Plain" }),
      serif: t({ description: "[typeface] Letters like a printed book's.", message: "Bookish" }),
    },
    now: t({ description: "Over how a company's page looks today.", message: "Now" }),
    ours: t("The look every new page starts with"),
    said: (facts) =>
      t({
        description:
          "Read aloud to someone who can't see a sample of a company's page. The colors are like “#1f6b57” and the typefaces like “Georgia”.",
        message:
          "Page {page}, text {text}, button {button}. Titles in {titleFace}, the rest in {wordFace}.",
        values: facts,
      }),
    title: t("Your colors and typeface"),
  };
}
