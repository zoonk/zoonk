"use client";

import { Link } from "@/components/link";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogDescription,
  CommandDialogTitle,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandKeyHints,
  CommandList,
} from "@zoonk/ui/components/command";
import { useCommandPaletteSearch } from "@zoonk/ui/hooks/use-command-palette-search";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { listenForCommandPaletteOpen } from "@zoonk/ui/lib/command-palette-event";
import { safeAsync } from "@zoonk/utils/error";
import { FileIcon, type LucideIcon } from "lucide-react";
import { type Route } from "next";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { searchAdminAction } from "./_actions/search-admin";
import { adminPages } from "./admin-navigation";

type PaletteItem = { detail?: string; href: Route; icon?: LucideIcon; label: string };
type PaletteGroup = { items: PaletteItem[]; label: string };

const PAGES = adminPages.map(({ icon, label, url }) => ({ href: url, icon, label }));

const EMPTY_RESULTS: { error: boolean; groups: PaletteGroup[]; query: string } = {
  error: false,
  groups: [],
  query: "",
};

async function search(query: string) {
  const { data, error } = await safeAsync(() => searchAdminAction(query));
  return { error: Boolean(error), groups: data ?? [], query };
}

export function AdminCommandPalette() {
  const pathname = usePathname();
  const params = useSearchParams();
  const currentUrl = `${pathname}${params.size > 0 ? `?${params.toString()}` : ""}`;
  return <Palette currentUrl={currentUrl} key={currentUrl} />;
}

function Palette({ currentUrl }: { currentUrl: string }) {
  const { closePalette, isOpen, isPending, open, query, results, returnFocusRef, setQuery } =
    useCommandPaletteSearch<typeof EMPTY_RESULTS>({
      emptyResults: EMPTY_RESULTS,
      onSearch: search,
    });

  useEffect(() => listenForCommandPaletteOpen(open), [open]);

  const trimmedQuery = query.trim();

  const pages = PAGES.filter((page) =>
    page.label.toLowerCase().includes(trimmedQuery.toLowerCase()),
  );

  const searching = trimmedQuery.length >= 2 && (isPending || results.query !== trimmedQuery);
  const takingLong = useTakingLong({ active: searching, afterMs: 800 });
  const records = results.query === trimmedQuery ? results.groups : [];

  const groups = [{ items: pages, label: "Pages" }, ...records].filter(
    (group) => group.items.length,
  );

  const failed = results.query === trimmedQuery && results.error;
  const empty = groups.length === 0 && !searching && !failed;

  return (
    <CommandDialog
      finalFocus={returnFocusRef}
      onOpenChange={(nextOpen) => !nextOpen && closePalette()}
      open={isOpen}
    >
      <CommandDialogTitle>Search admin</CommandDialogTitle>
      <CommandDialogDescription>
        Go to a page, or find a user, course, lesson or skill by name.
      </CommandDialogDescription>
      <Command
        autoHighlight="always"
        inline
        items={groups}
        itemToStringValue={(item: PaletteItem) => item.label}
        mode="none"
        onValueChange={setQuery}
        open
        value={query}
      >
        <CommandInput
          aria-label="Search pages and records"
          cancelLabel="Cancel"
          maxLength={100}
          placeholder="Search pages and records…"
        />
        {/* One box of a set height, so the palette doesn't resize as words and rows come and go. */}
        <div className="flex min-h-0 flex-1 flex-col sm:h-[min(60vh,28rem)] sm:flex-none">
          <div
            aria-live="polite"
            className="text-muted-foreground shrink-0 px-4 text-xs not-empty:pt-4 sm:px-5"
            role="status"
          >
            {takingLong && "Searching…"}
            {!searching && failed && "Search couldn't load. Edit your search to retry."}
            {empty &&
              (trimmedQuery.length < 2
                ? "Type at least 2 characters to find records."
                : "No results found.")}
          </div>
          <CommandList>
            {groups.map((group) => (
              <PaletteResults
                closePalette={closePalette}
                currentUrl={currentUrl}
                group={group}
                key={group.label}
              />
            ))}
          </CommandList>
        </div>
      </Command>
      <CommandKeyHints close="close" move="move" open="open" />
    </CommandDialog>
  );
}

function PaletteResults({
  closePalette,
  currentUrl,
  group,
}: {
  closePalette: () => void;
  currentUrl: string;
  group: PaletteGroup;
}) {
  return (
    <CommandGroup items={group.items}>
      <CommandGroupLabel>{group.label}</CommandGroupLabel>
      <CommandCollection>
        {(item: PaletteItem) => (
          <PaletteOption
            closePalette={closePalette}
            currentUrl={currentUrl}
            item={item}
            key={item.href}
          />
        )}
      </CommandCollection>
    </CommandGroup>
  );
}

function PaletteOption({
  closePalette,
  currentUrl,
  item,
}: {
  closePalette: () => void;
  currentUrl: string;
  item: PaletteItem;
}) {
  const pathname = item.href.split("?")[0] ?? "";

  const parent = PAGES.find(
    (page) => pathname === page.href || pathname.startsWith(`${page.href}/`),
  );

  const Icon = item.icon ?? parent?.icon ?? FileIcon;

  return (
    <CommandItem
      onClick={(event) => {
        if (
          item.href === currentUrl &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey &&
          !event.altKey
        ) {
          event.preventDefault();
          closePalette();
        }
      }}
      render={<Link href={item.href} />}
      value={item}
    >
      <Icon aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.detail && (
        <span className="text-muted-foreground max-w-[50%] truncate text-xs">{item.detail}</span>
      )}
    </CommandItem>
  );
}
