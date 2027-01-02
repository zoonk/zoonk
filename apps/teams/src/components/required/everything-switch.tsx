"use client";

import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";

/**
 * What's on the page is what's printed, so whoever asked for one line gets one page. Each way has an address of its
 * own: both at once would be every record twice.
 */
export function EverythingSwitch({ isOn, otherHref }: { isOn: boolean; otherHref: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [checked, setChecked] = useOptimistic(isOn);
  const [pending, startTransition] = useTransition();

  return (
    <div aria-busy={pending} className="print:hidden">
      <SwitchSettingRow
        checked={checked}
        label={t({
          description:
            "A switch over a list of who took which training, before printing it. On, everything kept of each record comes with it, and the lessons word for word.",
          message: "Add signatures, tests and every lesson",
        })}
        onCheckedChange={(next) =>
          startTransition(() => {
            setChecked(next);
            router.replace(otherHref, { scroll: false });
          })
        }
      />
    </div>
  );
}
