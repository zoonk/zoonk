"use client";

import { UsageDataSetting } from "@zoonk/learn/privacy/usage-data-setting";
import { rememberUsageDataChoice } from "@zoonk/usage-data/browser-usage-data";
import { setShareUsageDataAction } from "./usage-data-actions";

async function saveShare(share: boolean): Promise<boolean> {
  const saved = await setShareUsageDataAction(share);
  // The server set it for this site alone.
  await rememberUsageDataChoice(share);
  return saved;
}

export function UsageDataRow({ share }: { share: boolean }) {
  return <UsageDataSetting onChange={saveShare} share={share} />;
}
