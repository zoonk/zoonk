"use client";

import { isDashboardPath } from "@/lib/dashboard-path";
import { searchSiteAction } from "@/lib/page-actions";
import { useHasPlan } from "@/lib/use-has-plan";
import { type SiteSearchResults } from "@zoonk/core/brands/sites/site-content";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useWantLabel } from "@zoonk/learn/company/want-label";
import { GoalErrorAlert } from "@zoonk/learn/onboarding/entry/goal-error";
import { useSendProblem } from "@zoonk/learner-web/company/problem-start";
import { useSignUpHref } from "@zoonk/learner-web/components/learn/use-sign-up-href";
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
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { BookOpenIcon, type LucideIcon, PackageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";

type Ask = { problemId: string } | { words: string };

type Item = { icon: LucideIcon | typeof SendIcon; id: string; label: string } & (
  | { ask: Ask }
  | { href: string }
);

type AskItem = Extract<Item, { ask: Ask }>;

type Group = { items: Item[]; label: string };

const NO_RESULTS: SiteSearchResults = { courses: [], lessons: [], problems: [], products: [] };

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
      items: results.courses.map((course) => ({
        href: `/courses/${course.slug}`,
        icon: getMenu("courses").icon,
        id: course.id,
        label: course.title,
      })),
      label: t("Courses"),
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

function ItemContent({ busy, item: { icon: Icon, label } }: { busy?: boolean; item: Item }) {
  return (
    <>
      {busy ? <Spinner aria-hidden="true" /> : <Icon aria-hidden="true" />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </>
  );
}

type RowActions = { asking: Item | null; onAsk: (item: AskItem) => void; onOpen: () => void };

function PaletteRow({ asking, item, onAsk, onOpen }: RowActions & { item: Item }) {
  return "href" in item ? (
    <CommandItem onClick={onOpen} render={<Link href={item.href} />} value={item}>
      <ItemContent item={item} />
    </CommandItem>
  ) : (
    <CommandItem
      aria-busy={asking?.id === item.id || undefined}
      onClick={() => onAsk(item)}
      value={item}
    >
      <ItemContent busy={asking?.id === item.id} item={item} />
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

/** Mounted while the palette is open, so what stopped one question is gone by the next. */
function PaletteResults({
  companySlug,
  groups,
  onOpen,
}: {
  companySlug: string;
  groups: Group[];
  onOpen: () => void;
}) {
  const signUpHref = useSignUpHref();
  const { error, fail, send } = useSendProblem({ companySlug });
  const [asked, setAsked] = useState<Item | null>(null);
  const [busy, startTransition] = useTransition();

  const ask = (item: AskItem) => {
    if (busy) {
      return;
    }

    setAsked(item);

    startTransition(async () => {
      const { error: broke } = await safeAsync(() => send(item.ask));

      if (broke) {
        fail();
      }
    });
  };

  return (
    <>
      {error && (
        <div className="px-4 py-3">
          <GoalErrorAlert error={error} signUpHref={signUpHref} />
        </div>
      )}
      <CommandList>
        {groups.map((group) => (
          <PaletteGroup
            asking={busy ? asked : null}
            group={group}
            key={group.label}
            onAsk={ask}
            onOpen={onOpen}
          />
        ))}
      </CommandList>
    </>
  );
}

/**
 * A company's search: its products, its courses, what people ask it to teach, its lessons, and whatever was
 * typed as a new question for it.
 */
function Palette({ companySlug }: { companySlug: string }) {
  const t = useExtracted();
  const language = useAppLocale();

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
        <PaletteResults companySlug={companySlug} groups={groups} onOpen={closePalette} />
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
