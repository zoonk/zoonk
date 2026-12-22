"use client";

import { isDashboardPath } from "@/lib/dashboard-path";
import { searchSiteAction } from "@/lib/page-actions";
import { useHasPlan } from "@/lib/use-has-plan";
import { type SiteSearchResults } from "@zoonk/core/brands/sites/site-content";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useWantLabel } from "@zoonk/learn/company/want-label";
import { useSendProblem } from "@zoonk/learner-web/company/problem-start";
import { useCompanyPages } from "@zoonk/learner-web/frame/company-links";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { useLearnerSummary } from "@zoonk/learner-web/lib/learner/use-learner-summary";
import { getMenu } from "@zoonk/learner-web/lib/menu";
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
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useCommandPaletteSearch } from "@zoonk/ui/hooks/use-command-palette-search";
import { listenForCommandPaletteOpen } from "@zoonk/ui/lib/command-palette-event";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { BookOpenIcon, type LucideIcon, PackageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePathname } from "next/navigation";
import { useCallback, useEffect } from "react";

type Ask = { problemId: string } | { words: string };

type Item = { icon: LucideIcon | typeof SendIcon; id: string; label: string } & (
  | { ask: Ask }
  | { href: string }
);

type Group = { items: Item[]; label: string };

const NO_RESULTS: SiteSearchResults = { lessons: [], problems: [], products: [] };

/** A learner's own pages here, which a phone reaches only from search. */
function useOwnPages(): Item[] {
  const t = useExtracted();
  const hasPlan = useHasPlan();
  const signedIn = useLearnerSummary().status === "ready";

  if (!signedIn) {
    return [];
  }

  const pages = [
    ...(hasPlan
      ? ([
          { label: t("Today"), menu: "today" },
          { label: t("Plan"), menu: "journey" },
        ] as const)
      : []),
    { label: t("Mistakes notebook"), menu: "mistakes" },
    { label: t("Your lessons"), menu: "lessons" },
    { label: t("Settings"), menu: "settings" },
  ] as const;

  return pages.map(({ label, menu }) => {
    const { icon, url } = getMenu(menu);
    return { href: url, icon, id: url, label };
  });
}

function useGroups({ query, results }: { query: string; results: SiteSearchResults }): Group[] {
  const t = useExtracted();
  const wantLabel = useWantLabel();
  const own = useOwnPages();

  const company = useCompanyPages().map(({ icon, label, url }): Item => ({
    href: url,
    icon,
    id: url,
    label,
  }));

  const words = query.trim();
  const wanted = normalizeString(words);
  const pages = [...own, ...company].filter((page) => normalizeString(page.label).includes(wanted));

  const groups: Group[] = [
    { items: pages, label: t("Pages") },
    {
      items: results.products.map((product) => ({
        href: `/products/${product.slug}`,
        icon: PackageIcon,
        id: product.id,
        label: product.name,
      })),
      label: t("Products"),
    },
    {
      items: results.lessons.map((lesson) => ({
        href: `/learn/${lesson.id}`,
        icon: BookOpenIcon,
        id: lesson.id,
        label: lesson.title,
      })),
      label: t("Lessons"),
    },
    {
      items: [
        ...results.problems.map((problem) => ({
          ask: { problemId: problem.id },
          icon: SendIcon,
          id: problem.id,
          label: problem.title,
        })),
        ...(words ? [{ ask: { words }, icon: SendIcon, id: "ask", label: words }] : []),
      ],
      label: wantLabel,
    },
  ];

  return groups.filter((group) => group.items.length > 0);
}

function ItemContent({ icon: Icon, label }: Item) {
  return (
    <>
      <Icon aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </>
  );
}

function PaletteRow({
  item,
  onAsk,
  onOpen,
}: {
  item: Item;
  onAsk: (ask: Ask) => void;
  onOpen: () => void;
}) {
  return "href" in item ? (
    <CommandItem onClick={onOpen} render={<Link href={item.href} />} value={item}>
      <ItemContent {...item} />
    </CommandItem>
  ) : (
    <CommandItem onClick={() => onAsk(item.ask)} value={item}>
      <ItemContent {...item} />
    </CommandItem>
  );
}

function PaletteGroup({
  group,
  ...actions
}: Pick<React.ComponentProps<typeof PaletteRow>, "onAsk" | "onOpen"> & { group: Group }) {
  return (
    <CommandGroup items={group.items}>
      <CommandGroupLabel>{group.label}</CommandGroupLabel>
      <CommandCollection>
        {(item: Item) => <PaletteRow item={item} key={item.id} {...actions} />}
      </CommandCollection>
    </CommandGroup>
  );
}

/**
 * A company's search: its products, what people learn to do with them, its lessons, and whatever was
 * typed as a new question for it.
 */
function Palette({ companySlug }: { companySlug: string }) {
  const t = useExtracted();
  const language = useAppLocale();
  const { send } = useSendProblem({ companySlug });

  const search = useCallback(
    async (query: string) => (await searchSiteAction({ language, query })) ?? NO_RESULTS,
    [language],
  );

  const { closePalette, isOpen, open, query, results, returnFocusRef, setQuery } =
    useCommandPaletteSearch<SiteSearchResults>({ emptyResults: NO_RESULTS, onSearch: search });

  const groups = useGroups({ query, results });

  useEffect(
    () =>
      listenForCommandPaletteOpen((initial) => {
        open();

        if (initial) {
          setQuery(initial);
        }
      }),
    [open, setQuery],
  );

  const ask = async (asked: Ask) => {
    closePalette();
    const { data: sent } = await safeAsync(() => send(asked));

    if (!sent) {
      showErrorToast(t("We couldn’t send that. Try again."));
    }
  };

  return (
    <CommandDialog
      finalFocus={returnFocusRef}
      onOpenChange={(next) => !next && closePalette()}
      open={isOpen}
    >
      <CommandDialogTitle>{t("Search or ask")}</CommandDialogTitle>
      <CommandDialogDescription>
        {t("Go to a page, run an action or ask a question.")}
      </CommandDialogDescription>
      <Command
        autoHighlight="always"
        inline
        items={groups}
        itemToStringValue={(item: Item) => item.label}
        mode="none"
        onValueChange={setQuery}
        open
        value={query}
      >
        <CommandInput
          aria-label={t("Search or ask")}
          cancelLabel={t("Cancel")}
          placeholder={t("Search or ask…")}
        />
        <CommandList>
          {groups.map((group) => (
            <PaletteGroup
              group={group}
              key={group.label}
              onAsk={(asked) => void ask(asked)}
              onOpen={closePalette}
            />
          ))}
        </CommandList>
      </Command>
      <CommandKeyHints close={t("close")} move={t("move")} open={t("open")} />
    </CommandDialog>
  );
}

export function SitePalette({ companySlug }: { companySlug: string }) {
  const pathname = usePathname();

  // Each page starts with the palette closed and empty.
  return isDashboardPath(pathname) ? null : <Palette companySlug={companySlug} key={pathname} />;
}
