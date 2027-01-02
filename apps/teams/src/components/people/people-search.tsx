"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { PeopleInput } from "./people-input";

const PAUSE_MS = 250;

/** `path` is the page it searches, with whatever else its address says. */
export function PeopleSearch({
  byEmail,
  path,
  search,
}: {
  byEmail?: boolean;
  path: string;
  search: string;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState(search);
  const [searching, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const find = (text: string) => {
    setTyped(text);
    clearTimeout(timer.current);

    timer.current = setTimeout(() => {
      const [page = "", said] = path.split("?");
      const query = new URLSearchParams(said);

      if (text.trim()) {
        query.set("search", text.trim());
      }

      startTransition(() =>
        router.replace(query.size > 0 ? `${page}?${query}` : page, { scroll: false }),
      );
    }, PAUSE_MS);
  };

  return (
    <PeopleInput
      aria-busy={searching}
      byEmail={byEmail}
      className="sm:max-w-72"
      onSearch={find}
      value={typed}
    />
  );
}
