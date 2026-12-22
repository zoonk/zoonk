"use client";

import { UsageDataSetting } from "@zoonk/learn/privacy/usage-data-setting";
import { notifyUsageDataChoice } from "../lib/usage-data/usage-data-choice";
import { setShareUsageDataAction } from "./usage-data-actions";

async function saveShare(share: boolean): Promise<boolean> {
  const saved = await setShareUsageDataAction(share);
  notifyUsageDataChoice();
  return saved;
}

export function UsageDataRow({ share }: { share: boolean }) {
  return <UsageDataSetting onChange={saveShare} share={share} />;
}
