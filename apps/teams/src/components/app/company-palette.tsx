"use client";

import { searchCompanyAction } from "@/lib/actions/search-actions";
import { type CompanySearch } from "@zoonk/core/teams/search/search-company";
import { PaletteDialog, PaletteGroupRows } from "@zoonk/learn/shell/palette";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import { CommandItem, CommandList } from "@zoonk/ui/components/command";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useCommandPaletteSearch } from "@zoonk/ui/hooks/use-command-palette-search";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useCallback } from "react";
import { type CurrentCompany, useCompany } from "./company-context";
import { type PaletteItem, usePaletteGroups } from "./company-palette-groups";
import { TeamsLink } from "./teams-link";

/** `query` is what it answers, and `found` is null when the search couldn't be reached. */
type Answer = { found: CompanySearch | null; query: string };

const NO_ANSWER: Answer = { found: null, query: "" };

/** It stays while its page is on the way, which closes the palette when it arrives. */
function Row({ item, onStay }: { item: PaletteItem; onStay: () => void }) {
  const { detail, href, label } = item;
  const isHere = usePathname() === href;

  return (
    <CommandItem
      onClick={isHere ? onStay : undefined}
      render={<TeamsLink href={href} />}
      value={item}
    >
      {item.icon ? (
        <item.icon aria-hidden="true" />
      ) : (
        <PersonAvatar className="-mx-1" person={{ name: label }} />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {detail && <span className="text-muted-foreground shrink-0 text-xs">{detail}</span>}
    </CommandItem>
  );
}

function Palette({ current }: Pick<CurrentCompany, "current">) {
  const t = useExtracted();
  const { address } = current;

  const search = useCallback(
    async (query: string): Promise<Answer> => {
      const { data } = await safeAsync(() => searchCompanyAction(address, query));
      return { found: data, query };
    },
    [address],
  );

  const { closePalette, isOpen, query, results, returnFocusRef, setQuery } =
    useCommandPaletteSearch<Answer>({
      emptyResults: NO_ANSWER,
      minQueryLength: 1,
      onSearch: search,
    });

  const words = query.trim();
  const groups = usePaletteGroups({ company: current, found: results.found, words });
  const isAnswered = words === "" || results.query === words;
  const hasFailed = results.query !== "" && results.found === null;

  return (
    <PaletteDialog
      description={t("Go to a page, or find something by its name.")}
      finalFocus={returnFocusRef}
      isOpen={isOpen}
      items={groups}
      itemToStringValue={(item: PaletteItem) => item.label}
      label={t("Search")}
      onClose={closePalette}
      onValueChange={setQuery}
      placeholder={t("Search…")}
      value={query}
    >
      <div className="text-muted-foreground px-4 text-sm not-empty:py-4" role="status">
        {isAnswered && hasFailed && t("Couldn’t search. Try again.")}
        {isAnswered && !hasFailed && groups.length === 0 && t("Nothing found")}
      </div>
      <CommandList>
        {groups.map((group) => (
          <PaletteGroupRows items={group.items} key={group.label} label={group.label}>
            {(item) => <Row item={item} key={item.id} onStay={closePalette} />}
          </PaletteGroupRows>
        ))}
      </CommandList>
    </PaletteDialog>
  );
}

/** Finds what somebody can already open at the company on screen. */
export default function CompanyPalette() {
  const pathname = usePathname();
  const current = useCompany()?.current;

  // Each page starts with it closed and empty.
  return current && <Palette current={current} key={pathname} />;
}
