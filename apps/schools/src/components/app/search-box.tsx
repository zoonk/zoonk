"use client";

import { type AppRoute, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { SearchIcon } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";

const PAUSE_MS = 200;

/** Finds as someone types. The words are in the address, so going back finds them. */
export function SearchBox<Href extends string>({
  getPath,
  label,
  placeholder,
  query,
}: {
  getPath: (query: string) => AppRoute<Href>;
  label: string;
  placeholder: string;
  query: string;
}) {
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
        aria-label={label}
        autoComplete="off"
        onChange={(event) => {
          const next = event.target.value;
          setTyped(next);
          clearTimeout(timer.current);

          timer.current = setTimeout(() => {
            startTransition(() => {
              router.replace(getPath(next.trim()), { scroll: false });
            });
          }, PAUSE_MS);
        }}
        placeholder={placeholder}
        type="search"
        value={typed}
      />
    </InputGroup>
  );
}
