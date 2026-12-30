"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useRouter } from "../i18n/navigation";
import { getGoalStartHref } from "../lib/goals/goal-start-hrefs";

/**
 * On the page of a company nobody claimed, what someone wants opens Zoonk's own start with their
 * words in it. `words` are the ones another field on the page already has.
 */
export function StartOnZoonk({ words }: { words?: string }) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const wanted = (words ?? typed).trim();

  return (
    <form
      className={cn("flex flex-col items-start gap-3", words === undefined && "max-w-form")}
      onSubmit={(event) => {
        event.preventDefault();

        if (wanted) {
          router.push(getGoalStartHref(wanted));
        }
      }}
    >
      {words === undefined && (
        <>
          <label className="text-section" htmlFor={id}>
            {t("What do you want to do?")}
          </label>
          <Input
            autoComplete="off"
            id={id}
            onChange={(event) => setTyped(event.target.value)}
            value={typed}
          />
        </>
      )}
      <Button disabled={!wanted} type="submit" variant="outline">
        {t("Build my plan")}
      </Button>
    </form>
  );
}
