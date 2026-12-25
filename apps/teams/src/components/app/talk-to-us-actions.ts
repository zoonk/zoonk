"use server";

import {
  type FeedbackMessageInput,
  feedbackMessageInputSchema,
} from "@zoonk/core/feedback/contract";
import { submitFeedback } from "@zoonk/core/feedback/submit-feedback";
import { getMyCompanies } from "@zoonk/core/teams/company/my-companies";
import { mapJsonStrings } from "@zoonk/utils/json";
import { dropNullCharacters } from "@zoonk/utils/string";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** The account's own address, which only its owner and we see: a company never does. */
export async function readMyEmailAction(): Promise<string | null> {
  const mine = await getMyCompanies();
  return mine?.account.email ?? null;
}

export async function writeToUsAction(sent: Unchecked<FeedbackMessageInput>): Promise<boolean> {
  const [mine, { data }] = [
    await getMyCompanies(),
    feedbackMessageInputSchema.safeParse(mapJsonStrings(sent, dropNullCharacters)),
  ];

  if (!mine || !data) {
    return false;
  }

  await submitFeedback({ ...data, email: mine.account.email });
  return true;
}
