"use server";

import {
  type PagePublicationInput,
  pagePublicationInputSchema,
} from "@zoonk/core/people/publish/contract";
import { publishOwnPage, unpublishOwnPage } from "@zoonk/core/people/publish/publish-page";
import { askForPageReview } from "@zoonk/core/people/safety/report";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { logRefusedInput } from "../../lib/refused-input";
import { FAILED, type OwnPageOutcome, toOutcome } from "./own-page-outcome";

const DAY_LENGTH = 10;

/** `needs`: the answer that's still missing. `adultOn`: the day a younger person may publish from. */
export type PublishOutcome =
  | OwnPageOutcome
  | { adultOn: string; status: "tooYoung" }
  | { needs: "birthMonth" | "birthYear" | "username"; status: "incomplete" };

export async function publishPageAction(
  input: Unchecked<PagePublicationInput>,
): Promise<PublishOutcome> {
  const parsed = pagePublicationInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("publishPageAction", parsed.error);
    return FAILED;
  }

  const result = await publishOwnPage(parsed.data);

  if (result.status === "tooYoung") {
    return { adultOn: result.adultOn.toISOString().slice(0, DAY_LENGTH), status: "tooYoung" };
  }

  if (result.status === "incomplete") {
    return { needs: result.needs, status: "incomplete" };
  }

  return result.status === "removed" ? FAILED : toOutcome(result);
}

export async function unpublishPageAction(): Promise<OwnPageOutcome> {
  return toOutcome(await unpublishOwnPage());
}

export async function askForReviewAction(): Promise<boolean> {
  const { status } = await askForPageReview("");
  return status === "reported";
}
