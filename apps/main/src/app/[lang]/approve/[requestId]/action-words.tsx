import { type BrandAmounts } from "@zoonk/company-prices/brand-amounts";
import { type BrandActionReview } from "@zoonk/core/brands/approvals/brand-actions";
import { type BrandActionProblem } from "@zoonk/core/brands/approvals/define-brand-action";
import { type BrandRole } from "@zoonk/core/brands/team/roles";
import { type PriceLineName } from "@zoonk/learner-web/brands/plan-prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatPrice } from "@zoonk/utils/currency";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { getCompanyTermsUrl } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

type Words = {
  /** The way out, where "Cancel" would read as the action itself. */
  stay?: string;
  /** Who or what it's about, under the question. */
  subject?: string;
  /** What follows from it, when the question doesn't say it all. */
  after?: React.ReactNode;
  /** What it costs, in the lines every screen with a price uses. */
  prices?: { amounts: BrandAmounts; lines?: readonly PriceLineName[] };
  title: string;
};

type WordsByKind = {
  [Kind in BrandActionReview["kind"]]: (
    details: Extract<BrandActionReview, { kind: Kind }>["details"],
  ) => Words;
};

async function getRoleWords(): Promise<Record<BrandRole, string>> {
  const t = await getExtracted();

  return {
    admin: t("Admins edit content, approve changes and download the list of people."),
    member: t("Members edit content and suggest changes."),
    owner: t("Owners can do everything, including the team, billing and the domain."),
  };
}

type PageAction = "addPageLanguage" | "changeAddress" | "connectDomain" | "disconnectDomain";

/** What changes where the company's page is, or the languages it's in. */
async function getPageWords(): Promise<Pick<WordsByKind, PageAction>> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return {
    addPageLanguage: ({ isWritten, language }) => ({
      after: isWritten ? undefined : t("We write it from your website."),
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
    connectDomain: ({ hostname }) => ({
      after: t("Next, you’ll add a record where you manage this domain."),
      subject: hostname,
      title: t("Use this domain for your page?"),
    }),
    disconnectDomain: ({ hostname }) => ({
      after: t("Links to it stop working. Your zoonk.app address stays."),
      subject: hostname,
      title: t("Stop using this domain?"),
    }),
  };
}

/** An action without words here doesn't compile. */
async function getWordsByKind(): Promise<WordsByKind> {
  const [t, locale, roles, pageWords] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getRoleWords(),
    getPageWords(),
  ]);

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
    ...pageWords,
    cancelCompanyPlan: ({ endsAt }) => ({
      after: t(
        "You keep it until {date}. After that, new lessons use each learner’s own Zoonk plan.",
        {
          date: formatIsoDate({
            isoDate: endsAt.slice(0, "YYYY-MM-DD".length),
            locale,
            role: "sentence",
            today: new Date().toISOString().slice(0, "YYYY-MM-DD".length),
          }),
        },
      ),
      stay: t("Keep subscription"),
      title: t("Cancel your subscription?"),
    }),
    changeMemberRole: ({ email, name, role }) => ({
      after: roles[role],
      subject: email,
      title: {
        admin: t("Make {name} an admin?", { name }),
        member: t("Make {name} a member?", { name }),
        owner: t("Make {name} an owner?", { name }),
      }[role],
    }),
    exportPeople: ({ people }) => ({
      after: t("You can download the file for an hour."),
      subject: t("{count, plural, one {# person} other {# people}}", { count: people }),
      title: t("Download names and emails?"),
    }),
    inviteMember: ({ email, role }) => ({
      after: roles[role],
      subject: email,
      title: {
        admin: t("Invite an admin?"),
        member: t("Invite a member?"),
        owner: t("Invite an owner?"),
      }[role],
    }),
    openBillingPortal: () => ({ title: t("Open your card and invoices?") }),
    payForApplicants: ({ prices }) => ({
      prices: { amounts: prices, lines: ["lesson", "ai"] },
      title: t({
        description:
          "A company's owner agrees to pay for the lessons people take to get ready for its jobs.",
        message: "Pay for applicants’ lessons?",
      }),
    }),
    removeMember: ({ email, name }) => ({
      after: t({
        description: "Under “Remove Ana from the team?”. One person, whose gender we don't know.",
        message: "They lose access to your dashboard right away.",
      }),
      subject: email,
      title: t("Remove {name} from the team?", { name }),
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
    setToolsSeeTeam: ({ allowed }) =>
      allowed
        ? {
            after: t({
              description: "Under “Let your AI tools see team-only courses and docs?”.",
              message:
                "Everything in those courses and docs can then reach the companies that make the tools.",
            }),
            title: t("Let your AI tools see team-only courses and docs?"),
          }
        : {
            after: t("It applies to every tool right away."),
            title: t("Keep team-only courses and docs away from your AI tools?"),
          },
    subscribeCompany: ({ prices, resumes }) =>
      resumes
        ? { prices: { amounts: prices }, title: t("Keep your subscription?") }
        : {
            after: t.rich({
              description:
                "Under “Start your subscription?”, for a company's owner. <terms> is a link to what the company agrees to.",
              message:
                "You’ll pay on the next page. By subscribing, you agree to our <terms>terms for companies</terms>.",
              values: {
                terms: (chunks) => (
                  <a
                    className="soft-link"
                    href={getCompanyTermsUrl(locale)}
                    rel="noopener"
                    target="_blank"
                  >
                    {chunks}
                  </a>
                ),
              },
            }),
            prices: { amounts: prices },
            title: t("Start your subscription?"),
          },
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
    gone: t("There’s nothing left to approve here"),
    languageAdded: t("Your page is already in this language"),
    lastOwner: t("Make someone else an owner first"),
    tooManyAddresses: t("Too many tries. Try again in a while."),
    unavailable: t("Subscribing isn’t open yet"),
  };

  return words[problem];
}
