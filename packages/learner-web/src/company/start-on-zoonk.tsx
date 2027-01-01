"use client";

import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useRouter } from "../i18n/navigation";
import { getGoalStartHref } from "../lib/goals/goal-start-hrefs";

export function StartOnZoonk({ words }: { words?: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const wanted = (words ?? typed).trim();

  return (
    <form
      className="flex flex-col items-start gap-3"
      onSubmit={(event) => {
        event.preventDefault();

        if (wanted) {
          router.push(getGoalStartHref(wanted));
        }
      }}
    >
      {words === undefined && (
        <Input
          aria-label={t("What do you want to do?")}
          autoComplete="off"
          onChange={(event) => setTyped(event.target.value)}
          placeholder={t("What do you want to do?")}
          value={typed}
        />
      )}
      <Button className={wanted ? "" : "invisible"} type="submit" variant="outline">
        {t("Build my plan")}
      </Button>
    </form>
  );
}
