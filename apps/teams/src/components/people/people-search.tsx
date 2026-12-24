"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";

const PAUSE_MS = 250;

/** Finds somebody by name as they type, and keeps what they typed in the address. */
export function PeopleSearch({ company, search }: { company: string; search: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [typed, setTyped] = useState(search);
  const [searching, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const find = (text: string) => {
    setTyped(text);
    clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      const query = text.trim() ? `?search=${encodeURIComponent(text.trim())}` : "";

      startTransition(() =>
        router.replace(`${getCompanyPath(company, "/people")}${query}`, { scroll: false }),
      );
    }, PAUSE_MS);
  };

  return (
    <Input
      aria-busy={searching}
      aria-label={t("Search people")}
      className="max-w-sm"
      onChange={(event) => find(event.target.value)}
      placeholder={t("Search people")}
      type="search"
      value={typed}
    />
  );
}
