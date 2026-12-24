"use client";

import { getLibraryPath } from "@/lib/school-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";

const PAUSE_MS = 150;

function listFound(area: HTMLElement): HTMLElement[] {
  return [...area.querySelectorAll<HTMLElement>("[data-found] a")];
}

/**
 * The library's one box: a code or a few words, answered as somebody types. Down goes into what was found,
 * Enter opens the first one, and the words stay in the address so going back finds them.
 */
export function LibrarySearch({ children, find }: { children: React.ReactNode; find: string }) {
  const t = useExtracted();
  const router = useRouter();
  const area = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [typed, setTyped] = useState(find);
  const [isPending, startTransition] = useTransition();
  const label = t("Type a code or a topic");

  useEffect(() => () => clearTimeout(timer.current), []);

  const move = (event: React.KeyboardEvent, by: -1 | 1) => {
    const found = area.current ? listFound(area.current) : [];
    const next = found.findIndex((link) => link.contains(document.activeElement)) + by;

    if (found.length === 0) {
      return;
    }

    event.preventDefault();

    if (next < 0) {
      area.current?.querySelector("input")?.focus();
    } else {
      found[Math.min(next, found.length - 1)]?.focus();
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- The arrows only move between the box and its links, which Tab reaches too.
    <div
      className="flex flex-col gap-6"
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          move(event, 1);
        } else if (event.key === "ArrowUp") {
          move(event, -1);
        }
      }}
      ref={area}
    >
      <InputGroup className="bg-card h-14 rounded-2xl shadow-[0_1px_2px_rgb(0_0_0/0.04),0_12px_32px_-16px_rgb(0_0_0/0.18)] sm:h-16">
        <InputGroupAddon className="ps-4 sm:ps-5">
          {isPending ? (
            <Spinner aria-hidden="true" className="size-5" />
          ) : (
            <SearchIcon aria-hidden="true" className="size-5" />
          )}
        </InputGroupAddon>
        <InputGroupInput
          aria-label={label}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className="text-lg sm:text-xl"
          enterKeyHint="search"
          onChange={(event) => {
            const next = event.target.value;
            setTyped(next);
            clearTimeout(timer.current);

            timer.current = setTimeout(() => {
              startTransition(() => {
                router.replace(getLibraryPath(next.trim()), { scroll: false });
              });
            }, PAUSE_MS);
          }}
          onKeyDown={(event) => {
            // What's listed answers the words that are there, never the ones before them.
            if (event.key === "Enter" && !isPending && typed.trim() === find && area.current) {
              listFound(area.current)[0]?.click();
            }
          }}
          placeholder={t("Type a code or a topic…")}
          spellCheck={false}
          type="search"
          value={typed}
        />
      </InputGroup>
      <div aria-busy={isPending} data-found="">
        {children}
      </div>
    </div>
  );
}
