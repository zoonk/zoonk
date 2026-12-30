"use client";

import { searchSiteAction } from "@/lib/page-actions";
import { useHasPlan } from "@/lib/use-has-plan";
import { type SiteSearchResults } from "@zoonk/core/brands/sites/site-content";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePageNames } from "@zoonk/learn/shell/use-page-names";
import {
  useAskCompany,
  useSendToCompanyLabel,
  useSentToCompanyLabel,
} from "@zoonk/learner-web/company/ask-company";
import { getLessonHref } from "@zoonk/learner-web/company/lesson-href";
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
import { Spinner } from "@zoonk/ui/components/spinner";
import { useCommandPaletteSearch } from "@zoonk/ui/hooks/use-command-palette-search";
import { listenForCommandPaletteOpen } from "@zoonk/ui/lib/command-palette-event";
import { cn } from "@zoonk/ui/lib/utils";
import { normalizeString } from "@zoonk/utils/string";
import { BookOpenIcon, type LucideIcon, PackageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useEffect } from "react";

/** `takesQuestions` once its page is live, for someone to be there to read them. */
export type AskedCompany = { name: string; slug: string; takesQuestions: boolean };

type Ask = { words: string };

type Item = { icon: LucideIcon | typeof SendIcon; id: string; label: string } & (
  | { ask: Ask }
  | { href: string }
);

type AskItem = Extract<Item, { ask: Ask }>;

type Group = { items: Item[]; label: string };

const NO_RESULTS: SiteSearchResults = { lessons: [], products: [] };

/** A learner's own pages here, which a phone reaches only from search. */
function useOwnPages(): Item[] {
  const t = useExtracted();
  const names = usePageNames();
  const hasPlan = useHasPlan();
  const signedIn = useLearnerSummary().status === "ready";

  if (!signedIn) {
    return [];
  }

  const pages = [
    ...(hasPlan
      ? ([
          { label: names.learn, menu: "learn" },
          { label: names.practice, menu: "practice" },
          { label: names.stages, menu: "stages" },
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

function useGroups({
  askLabel,
  query,
  results,
}: {
  /** Over what someone typed, for a company that takes questions. */
  askLabel: string | null;
  query: string;
  results: SiteSearchResults;
}): Group[] {
  const t = useExtracted();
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
        href: getLessonHref({ ...lesson, home: "" }),
        icon: BookOpenIcon,
        id: lesson.id,
        label: lesson.title,
      })),
      label: t("Lessons"),
    },
    {
      items: words && askLabel ? [{ ask: { words }, icon: SendIcon, id: "ask", label: words }] : [],
      label: askLabel ?? "",
    },
  ];

  return groups.filter((group) => group.items.length > 0);
}

function ItemContent({ busy, item: { icon: Icon, label } }: { busy?: boolean; item: Item }) {
  return (
    <>
      {busy ? <Spinner aria-hidden="true" /> : <Icon aria-hidden="true" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </>
  );
}

type RowActions = { asking: boolean; onAsk: (item: AskItem) => void; onOpen: () => void };

function PaletteRow({ asking, item, onAsk, onOpen }: RowActions & { item: Item }) {
  return "href" in item ? (
    <CommandItem onClick={onOpen} render={<Link href={item.href} />} value={item}>
      <ItemContent item={item} />
    </CommandItem>
  ) : (
    <CommandItem aria-busy={asking || undefined} onClick={() => onAsk(item)} value={item}>
      <ItemContent busy={asking} item={item} />
    </CommandItem>
  );
}

function PaletteGroup({ group, ...actions }: RowActions & { group: Group }) {
  return (
    <CommandGroup items={group.items}>
      <CommandGroupLabel>{group.label}</CommandGroupLabel>
      <CommandCollection>
        {(item: Item) => <PaletteRow item={item} key={item.id} {...actions} />}
      </CommandCollection>
    </CommandGroup>
  );
}

/** Mounted while the palette is open, so what was sent once is gone by the next. */
function PaletteResults({
  company,
  groups,
  onOpen,
}: {
  company: AskedCompany;
  groups: readonly Group[];
  onOpen: () => void;
}) {
  const t = useExtracted();
  const sent = useSentToCompanyLabel(company.name);
  const { ask, busy, outcome } = useAskCompany(company);
  const asked = groups.flatMap(({ items }) => items).find((item) => "ask" in item);
  const said = asked && outcome?.words === asked.label ? outcome : null;

  return (
    <>
      {said && (
        <p
          className={cn(
            "flex items-center gap-2 px-4 pt-3 text-sm font-medium",
            !said.isSent && "text-destructive-text",
          )}
          role={said.isSent ? "status" : "alert"}
        >
          {said.isSent && <DoneMark />}
          {said.isSent ? sent : t("That didn’t go through. Try again.")}
        </p>
      )}
      <CommandList>
        {groups.map((group) => (
          <PaletteGroup
            asking={busy}
            group={group}
            key={group.label}
            onAsk={(item) => {
              if (!busy && !said?.isSent) {
                ask(item.ask.words);
              }
            }}
            onOpen={onOpen}
          />
        ))}
      </CommandList>
    </>
  );
}

export function SitePaletteDialog({ company }: { company: AskedCompany }) {
  const t = useExtracted();
  const language = useAppLocale();

  const search = useCallback(
    async (query: string) => (await searchSiteAction({ language, query })) ?? NO_RESULTS,
    [language],
  );

  const { closePalette, isOpen, open, query, results, returnFocusRef, setQuery } =
    useCommandPaletteSearch<SiteSearchResults>({ emptyResults: NO_RESULTS, onSearch: search });

  const askLabel = useSendToCompanyLabel(company.name);
  const groups = useGroups({ askLabel: company.takesQuestions ? askLabel : null, query, results });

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
        <PaletteResults company={company} groups={groups} onOpen={closePalette} />
      </Command>
      <CommandKeyHints close={t("close")} move={t("move")} open={t("open")} />
    </CommandDialog>
  );
}
