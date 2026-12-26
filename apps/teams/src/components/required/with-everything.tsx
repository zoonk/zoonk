"use client";

import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** What's on the page is what's printed, so whoever asked for one line gets one page. */
export function WithEverything({
  everything,
  list,
}: {
  everything: React.ReactNode;
  list: React.ReactNode;
}) {
  const t = useExtracted();
  const [isOn, setIsOn] = useState(false);

  return (
    <>
      <div className="print:hidden">
        <SwitchSettingRow
          checked={isOn}
          label={t({
            description:
              "A switch over a list of who took which training, before printing it. On, everything kept of each record comes with it, and the lessons word for word.",
            message: "Add signatures, tests and every lesson",
          })}
          onCheckedChange={setIsOn}
        />
      </div>
      {isOn ? everything : list}
    </>
  );
}
