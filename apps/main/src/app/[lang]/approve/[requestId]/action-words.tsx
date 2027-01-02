import { type BrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { type BrandActionReview } from "@zoonk/core/brands/approvals/brand-actions";
import { type BrandActionProblem } from "@zoonk/core/brands/approvals/define-brand-action";
import { type PriceLineName } from "@zoonk/learner-web/brands/plan-prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { getExtracted } from "next-intl/server";

type Words = {
  /** Who or what it's about, under the question. */
  subject?: string;
  /** What follows from it, when the question doesn't say it all. */
  after?: string;
  /** What it costs, in the lines every screen with a price uses. */
  prices?: { amounts: BrandAmounts; lines?: readonly PriceLineName[] };
  title: string;
};

type WordsByKind = {
  [Kind in BrandActionReview["kind"]]: (
    details: Extract<BrandActionReview, { kind: Kind }>["details"],
  ) => Words;
};

/** An action without words here doesn't compile. */
async function getWordsByKind(): Promise<WordsByKind> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const adminCan = t("Admins edit content, approve changes and download the list of people.");
  const ownerCan = t("Owners can do everything, including the team, billing and the domain.");

  const price = (cents: number) => formatPrice(cents, "usd", locale);

  // The page itself counts toward the limit, so lessons can use only what's beyond it.
  const afterLimit = ({ monthCents, toCents }: { monthCents: number; toCents: number | null }) => {
    if (toCents === null) {
      return t("Your bill can then grow with every new learner.");
    }

    return toCents > monthCents
      ? t(
          "That leaves {price} for lessons. After that, new ones use each learner’s own Zoonk plan.",
          { price: price(toCents - monthCents) },
        )
      : t({
          description:
            "Under “Limit your bill to $49 a month?”, when that's only what the page itself costs.",
          message:
            "The limit covers only your page, so new lessons use each learner’s own Zoonk plan.",
        });
  };

  return {
    addPageLanguage: ({ isWritten, language }) => ({
      after: isWritten
        ? undefined
        : t({
            description:
              "Under “Add Spanish to your page?”. The page's own words are the line under its name and what it says of each product; lessons aren't translated.",
            message: "We translate the page’s own words, not its lessons.",
          }),
      title: t("Add {language} to your page?", {
        language: getLanguageNameInSentence({ targetLanguage: language, userLanguage: locale }),
      }),
    }),
    changeAddress: ({ from, to }) => ({
      after: t({
        description:
          "Under “Change your page’s address?”. {address} is the one it has now, such as acme.zoonk.app.",
        message: "Links to {address} keep working.",
        values: { address: `${from}.zoonk.app` },
      }),
      subject: `${to}.zoonk.app`,
      title: t("Change your page’s address?"),
    }),
    exportPeople: ({ people }) => ({
      after: t("You can download the file for an hour."),
      subject: t("{count, plural, one {# person} other {# people}}", { count: people }),
      title: t("Download names and emails?"),
    }),
    inviteAdmin: ({ email }) => ({ after: adminCan, subject: email, title: t("Invite an admin?") }),
    inviteOwner: ({ email }) => ({ after: ownerCan, subject: email, title: t("Invite an owner?") }),
    makeAdmin: ({ email, name }) => ({
      after: adminCan,
      subject: email,
      title: t("Make {name} an admin?", { name }),
    }),
    makeOwner: ({ email, name }) => ({
      after: ownerCan,
      subject: email,
      title: t("Make {name} an owner?", { name }),
    }),
    payForApplicants: ({ prices }) => ({
      prices: { amounts: prices, lines: ["lesson", "ai"] },
      title: t({
        description:
          "A company's owner agrees to pay for the lessons people take to get ready for its jobs.",
        message: "Pay for applicants’ lessons?",
      }),
    }),
    setMonthlyLimit: ({ fromCents, prices, toCents }) => ({
      after: afterLimit({ monthCents: prices.month, toCents }),
      prices: { amounts: prices },
      subject:
        fromCents === null
          ? undefined
          : t({
              description:
                "The monthly limit a company has today, under the new one it's asked to approve.",
              message: "Currently {price}",
              values: { price: price(fromCents) },
            }),
      title:
        toCents === null
          ? t("Remove your monthly limit?")
          : t("Limit your bill to {price} a month?", { price: price(toCents) }),
    }),
  };
}

export async function getActionWords(action: BrandActionReview): Promise<Words> {
  const words = await getWordsByKind();
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each kind's words take that kind's details, which TypeScript can't follow through a lookup.
  return (words[action.kind] as (details: unknown) => Words)(action.details);
}

/** Why it can't be done now. A new problem without words here doesn't compile. */
export async function getProblemWords(problem: BrandActionProblem): Promise<string> {
  const t = await getExtracted();

  const words: Record<BrandActionProblem, string> = {
    addressRefused: t("This address can’t be used"),
    addressTaken: t({
      description:
        "When the address someone picked for their company's page belongs to another company, or is a name people know it by.",
      message: "Someone else goes by this name",
    }),
    addressesFull: t({
      description:
        "A company's page keeps its old web addresses, and this one has as many as a page can.",
      message: "This page has too many addresses",
    }),
    alreadyMember: t({
      description: "Why someone can't be invited. One person, whose gender we don't know.",
      message: "They’re already on the team",
    }),
    alreadySubscribed: t("You’re already subscribed"),
    domainTaken: t("Another page already uses this address."),
    gone: t("There’s nothing left to approve here"),
    languageAdded: t("Your page is already in this language"),
    lastOwner: t("Make someone else an owner first"),
    tooManyAddresses: t("Too many tries. Try again in a while."),
  };

  return words[problem];
}
