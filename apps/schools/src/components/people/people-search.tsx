"use client";

import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { type PeopleKind } from "./people-list";
import { getPeoplePath } from "./people-path";

const PAUSE_MS = 200;

/** Any name, a parent's name or a number. The words are in the address, so going back finds them. */
export function PeopleSearch({ kind, query }: { kind: PeopleKind; query: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [typed, setTyped] = useState(query);
  const [isPending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <InputGroup>
      <InputGroupAddon>
        {isPending ? <Spinner aria-hidden="true" /> : <SearchIcon aria-hidden="true" />}
      </InputGroupAddon>
      <InputGroupInput
        aria-label={t("Search by name, family or number")}
        autoComplete="off"
        onChange={(event) => {
          const next = event.target.value;
          setTyped(next);
          clearTimeout(timer.current);

          timer.current = setTimeout(() => {
            startTransition(() => {
              router.replace(getPeoplePath({ kind, query: next.trim() }), { scroll: false });
            });
          }, PAUSE_MS);
        }}
        placeholder={t("Name, family or number")}
        type="search"
        value={typed}
      />
    </InputGroup>
  );
}
