"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function FinderField({
  onFocus,
  onKeyDown,
  onType,
  value,
}: {
  onFocus: () => void;
  onKeyDown: React.KeyboardEventHandler<HTMLElement>;
  onType: (words: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const question = t("What do you want to do?");

  return (
    <InputGroup className="lg:w-92 lg:shrink-0">
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        aria-label={question}
        autoComplete="off"
        onChange={(event) => onType(event.target.value)}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        placeholder={question}
        type="search"
        value={value}
      />
    </InputGroup>
  );
}
