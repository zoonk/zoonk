"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** Where an official code or a few words of its topic are typed. */
export function TopicBox({
  className,
  inputClassName,
  isPending,
  onEnter,
  onType,
  typed,
}: {
  className?: string;
  inputClassName?: string;
  isPending: boolean;
  onEnter?: () => void;
  onType: (typed: string) => void;
  typed: string;
}) {
  const t = useExtracted();

  return (
    <InputGroup className={className}>
      <InputGroupAddon className={cn(inputClassName && "ps-4 sm:ps-5")}>
        {isPending ? (
          <Spinner aria-hidden="true" className={cn(inputClassName && "size-5")} />
        ) : (
          <SearchIcon aria-hidden="true" className={cn(inputClassName && "size-5")} />
        )}
      </InputGroupAddon>
      <InputGroupInput
        aria-label={t("Type a code or a topic")}
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        className={inputClassName}
        enterKeyHint="search"
        onChange={(event) => onType(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            onEnter?.();
          }
        }}
        placeholder={t("Type a code or a topic…")}
        spellCheck={false}
        type="search"
        value={typed}
      />
    </InputGroup>
  );
}
