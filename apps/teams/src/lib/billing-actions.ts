"use server";

import { showChange } from "@zoonk/core/cache/show-change";
import { changeTeams, readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { setAiLimit, switchUse } from "@zoonk/core/teams/money/change-ai";
import {
  askOwnerToPay,
  changePlan,
  confirmPayment,
  openCardPage,
  openCheckout,
} from "@zoonk/core/teams/money/change-plan";
import { seeOffer } from "@zoonk/core/teams/money/see-offer";
import { leaveFromAction } from "@zoonk/learner-web/lib/leave-from-action";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { type Offer } from "./billing";

const addressSchema = z.string().min(1);

const useSchema = z.object({
  company: addressSchema,
  on: z.boolean(),
  what: z.enum(["calls", "chats", "help"]),
});

const limitSchema = z.object({ company: addressSchema, limitCents: z.int().positive().nullable() });
const wordsSchema = z.object({ company: addressSchema, words: z.string().trim().min(1) });

const planSchema = z.object({ change: z.enum(["canceled", "resumed"]), company: addressSchema });

/** An action can't ask which language its page is in, so the page says it. */
const checkoutSchema = wordsSchema.extend({
  locale: z.enum(SUPPORTED_LOCALES),
  /** Where they come back to, after the company's address. */
  page: z.string().optional(),
});

type Saved = { status: "failed" | "saved" };

function toSaved({ status }: { status: string }): Saved {
  if (status !== "ready" && status !== "done") {
    return { status: "failed" };
  }

  showChange();
  return { status: "saved" };
}

/** Null for whoever may not see it. */
export async function readOfferAction(company: Unchecked<string>): Promise<Offer | null> {
  const { data } = addressSchema.safeParse(company);
  const answer = data ? await readTeams(seeOffer, { company: data, input: {} }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

export async function switchUseAction(sent: Unchecked<z.input<typeof useSchema>>): Promise<Saved> {
  const { data } = useSchema.safeParse(sent);

  return data
    ? toSaved(
        await changeTeams(switchUse, {
          company: data.company,
          input: { on: data.on, what: data.what },
        }),
      )
    : { status: "failed" };
}

export async function setLimitAction(sent: Unchecked<z.input<typeof limitSchema>>): Promise<Saved> {
  const { data } = limitSchema.safeParse(sent);

  return data
    ? toSaved(
        await changeTeams(setAiLimit, {
          company: data.company,
          input: { limitCents: data.limitCents },
        }),
      )
    : { status: "failed" };
}

/** Leaves for the page Stripe opened. It answers only when there's none. */
function leaveFor(opened: Awaited<ReturnType<typeof openCheckout>>): Saved {
  return opened.status === "open" ? leaveFromAction(opened.returnTo) : toSaved(opened);
}

export async function openCheckoutAction(
  sent: Unchecked<z.input<typeof checkoutSchema>>,
): Promise<Saved> {
  const { data } = checkoutSchema.safeParse(sent);

  return data
    ? leaveFor(
        await openCheckout({
          company: data.company,
          locale: data.locale,
          page: data.page,
          words: data.words,
        }),
      )
    : { status: "failed" };
}

export async function openCardPageAction(company: Unchecked<string>): Promise<Saved> {
  const { data } = addressSchema.safeParse(company);
  return data ? leaveFor(await openCardPage(data)) : { status: "failed" };
}

export async function changePlanAction(
  sent: Unchecked<z.input<typeof planSchema>>,
): Promise<Saved> {
  const { data } = planSchema.safeParse(sent);

  return data
    ? toSaved(await changePlan({ change: data.change, company: data.company }))
    : { status: "failed" };
}

export async function confirmPaymentAction(company: Unchecked<string>): Promise<boolean> {
  const { data } = addressSchema.safeParse(company);
  return data ? confirmPayment(data) : false;
}

export async function askOwnerAction(sent: Unchecked<z.input<typeof wordsSchema>>): Promise<Saved> {
  const { data } = wordsSchema.safeParse(sent);

  return data
    ? toSaved(
        await changeTeams(askOwnerToPay, { company: data.company, input: { words: data.words } }),
      )
    : { status: "failed" };
}
