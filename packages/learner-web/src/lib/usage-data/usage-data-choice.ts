import { readUsageDataCookie, rememberUsageDataChoice } from "@zoonk/usage-data/browser-usage-data";
import { parseUsageDataCookie } from "@zoonk/utils/usage-data";
import { sendFromBrowser } from "../api/browser-api";

async function saveAccountChoice(share: boolean): Promise<boolean> {
  const response = await sendFromBrowser({
    body: { shareUsageData: share },
    method: "PATCH",
    path: "/v1/me/learning-profile",
  });

  return Boolean(response?.ok);
}

let carried = false;

/**
 * A choice made as a visitor goes with the account once there is one, so the server's events
 * follow it. Resolves to whether the account has it; nothing to carry counts as done.
 */
export async function carryUsageDataChoiceToAccount(): Promise<boolean> {
  const share = parseUsageDataCookie(readUsageDataCookie());

  if (carried || share === null) {
    return true;
  }

  carried = await saveAccountChoice(share);
  return carried;
}

/**
 * This browser keeps it at once; an account keeps it too, so its other devices and the events the
 * server sends follow it. Resolves to whether the account saved it.
 */
export async function chooseUsageDataSharing({
  saveToAccount,
  share,
}: {
  saveToAccount: boolean;
  share: boolean;
}): Promise<boolean> {
  await rememberUsageDataChoice(share);

  if (!saveToAccount) {
    return true;
  }

  return saveAccountChoice(share);
}
