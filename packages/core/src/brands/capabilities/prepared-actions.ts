import "server-only";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { type BrandActor } from "../_utils/brand-actor";
import { type ApprovedActionInput } from "../approvals/brand-actions";
import { type BrandActionProblem } from "../approvals/define-brand-action";
import { storeBrandAction } from "../approvals/store-brand-action";
import { MONTHLY_LIMIT_CENTS } from "../billing/limit-contract";
import { addressSchema, readAddressOwner, refuseAddress } from "../pages/change-address";
import { checkPickedAddress } from "../pages/check-picked-address";
import { defineCapability } from "./define-capability";

const preparedSchema = z.object({
  approveAt: z
    .url()
    .meta({
      description: "Give this to the person: only they can open it, and it does exactly this",
    }),
  done: z.literal(false).meta({ description: "Nothing changed yet" }),
  expiresAt: z.iso.datetime().meta({ description: "After this, ask again for a new address" }),
});

const PROBLEMS: Partial<Record<BrandActionProblem, string>> = {
  addressRefused:
    "This address can't be used. Use at least 3 lowercase letters, numbers and dashes, and no word that reads as Zoonk's own, such as login.",
  addressTaken: "Another company has this address or goes by this name. Pick another.",
  addressesFull:
    "This page already holds as many addresses as it can. It can go back to one it had. For a new one, they write to hello@zoonk.com.",
  languageAdded: "The page is already in this language.",
  tooManyAddresses: "Too many new addresses were tried today. Try again tomorrow.",
};

/** The tool's own person signs it with a passkey on zoonk.com: only their own press goes without one. */
async function prepare(actor: BrandActor, action: ApprovedActionInput) {
  return answer(await storeBrandAction(actor, action));
}

function answer(stored: Awaited<ReturnType<typeof storeBrandAction>>) {
  return stored.status === "approvalNeeded"
    ? {
        data: {
          approveAt: stored.url,
          done: false as const,
          expiresAt: stored.expiresAt.toISOString(),
        },
        status: "ok" as const,
      }
    : {
        message:
          ("problem" in stored && PROBLEMS[stored.problem]) || "This can't be done as it's asked.",
        status: "invalid" as const,
      };
}

const { max: MAX_LIMIT, min: MIN_LIMIT } = MONTHLY_LIMIT_CENTS;

export const prepareMonthlyLimit = defineCapability({
  command: "limit",
  description:
    "Prepares a new limit for the company's whole monthly bill, the subscription included. Nothing changes until the owner this connection belongs to approves it with a passkey at approveAt: always give them that link.",
  effect: "propose",
  input: z.strictObject({
    limitCents: z
      .int()
      .nonnegative()
      .max(MAX_LIMIT)
      .refine((cents) => cents === 0 || cents >= MIN_LIMIT, {
        error: `The limit counts the whole bill, and the page alone is ${MIN_LIMIT} of it, so ${MIN_LIMIT} is the lowest and leaves nothing for lessons. If they meant this amount for lessons, add ${MIN_LIMIT} to it. 0 takes the limit away.`,
      })
      .meta({
        description: `In US cents: 7500 is $75 a month. The page alone is ${MIN_LIMIT} of it, so that's the lowest and leaves nothing for lessons. 0 takes the limit away`,
      }),
  }),
  method: "POST",
  name: "prepare_monthly_limit",
  output: preparedSchema,
  path: "/monthly-limit",
  role: "owner",
  run: (actor, { limitCents }) =>
    prepare(actor, { input: { limitCents: limitCents || null }, kind: "setMonthlyLimit" }),
  summary: "Prepare a monthly limit for your bill, for an owner to approve",
  title: "Prepare a monthly limit",
});

export const preparePayForApplicants = defineCapability({
  command: "openings pay",
  description:
    "Prepares paying for everyone who prepares for the company's jobs. It spends the company's money, so nothing changes until the owner this connection belongs to approves it with a passkey at approveAt: always give them that link. get_company says whether it's on; an admin turns it off in the dashboard, under Jobs.",
  effect: "propose",
  input: z.strictObject({}),
  method: "POST",
  name: "prepare_pay_for_applicants",
  output: preparedSchema,
  path: "/openings/pay",
  role: "owner",
  run: (actor) => prepare(actor, { input: {}, kind: "payForApplicants" }),
  summary: "Prepare paying for people who prepare for your jobs, for an owner to approve",
  title: "Prepare paying for applicants",
});

export const preparePageLanguage = defineCapability({
  command: "page language",
  description:
    "Prepares the company's page in one more language, for about a cent: Zoonk translates the line under its name, its products' lines and its topics, never a lesson. Nothing changes until the person this connection belongs to approves it with a passkey at approveAt: always give them that link.",
  effect: "propose",
  input: z.strictObject({
    language: z.enum(SUPPORTED_LOCALES).meta({ description: "Such as es for Spanish" }),
  }),
  method: "POST",
  name: "prepare_page_language",
  output: preparedSchema,
  path: "/page/languages",
  role: "admin",
  run: (actor, { language }) => prepare(actor, { input: { language }, kind: "addPageLanguage" }),
  summary: "Prepare your page in one more language, for an admin to approve",
  title: "Prepare a page language",
});

export const preparePageAddress = defineCapability({
  command: "page address",
  description:
    "Prepares another address for the company's page: the name before .zoonk.app. The one it has goes on opening the page. Nothing changes until the owner this connection belongs to approves it with a passkey at approveAt: always give them that link.",
  effect: "propose",
  input: z.strictObject({
    name: addressSchema.meta({
      description:
        "The name before .zoonk.app, such as acme for acme.zoonk.app: lowercase letters, numbers and dashes. A name from the company's own website is always fine; no other company's name works",
    }),
  }),
  method: "POST",
  name: "prepare_page_address",
  output: preparedSchema,
  path: "/page/address",
  role: "owner",
  run: async (actor, { name }) => {
    const owner = await readAddressOwner(actor);
    // The dashboard's field asked this already. A tool's name is judged here, before it's stored.
    const status = owner ? await checkPickedAddress({ owner, slug: name }) : "refused";

    return status === "available"
      ? prepare(actor, { input: { slug: name }, kind: "changeAddress" })
      : answer(refuseAddress(status));
  },
  summary: "Prepare another address for your page, for an owner to approve",
  title: "Prepare a page address",
});
