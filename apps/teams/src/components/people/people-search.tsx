"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PeopleInput } from "./people-input";

const PAUSE_MS = 250;

/** Finds somebody by name as they type, and keeps what they typed in the address. */
export function PeopleSearch({ company, search }: { company: string; search: string }) {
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

  return <PeopleInput aria-busy={searching} className="max-w-sm" onSearch={find} value={typed} />;
}
