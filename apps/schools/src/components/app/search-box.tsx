"use client";

import { useTypedQuery } from "@/lib/use-typed-query";
import { type AppRoute } from "@zoonk/learner-web/i18n/navigation";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { SearchIcon } from "lucide-react";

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
  const { isPending, type, typed } = useTypedQuery({ getPath, pauseMs: PAUSE_MS, query });

  return (
    <InputGroup>
      <InputGroupAddon>
        {isPending ? <Spinner aria-hidden="true" /> : <SearchIcon aria-hidden="true" />}
      </InputGroupAddon>
      <InputGroupInput
        aria-label={label}
        autoComplete="off"
        onChange={(event) => type(event.target.value)}
        placeholder={placeholder}
        type="search"
        value={typed}
      />
    </InputGroup>
  );
}
