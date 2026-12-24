"use client";

import { canAsk } from "@/lib/can-open";
import { type FoundPerson } from "@zoonk/core/schools/ask/find-people";
import { useTodayInZone } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import {
  Command,
  CommandCollection,
  CommandDialog,
  CommandDialogDescription,
  CommandDialogTitle,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandKeyHints,
  CommandList,
} from "@zoonk/ui/components/command";
import { useCommandPaletteSearch } from "@zoonk/ui/hooks/use-command-palette-search";
import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { listenForCommandPaletteOpen } from "@zoonk/ui/lib/command-palette-event";
import { useExtracted } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { type SchoolMenu } from "../app/school-navigation";
import { ListCredits } from "../library/official-text";
import { type SearchGroup, type SearchRow, buildGroups, listTaskClasses } from "./build-groups";
import { buildOwnGroups } from "./build-own-groups";
import { type SearchSchool } from "./school-search";
import { lookForPeople } from "./search-requests";
import { SearchOption } from "./search-row";
import { type ClassTask, useClassTasks } from "./use-class-tasks";
import { type LibrarySaid, useLibrarySaid } from "./use-library-said";
import { useOwnPages } from "./use-own-pages";
import { usePageTasks } from "./use-page-tasks";
import { type Known, useSearchStart } from "./use-search-start";
import { WordsOption, type WordsRow } from "./words-option";

const SHORTEST = 2;
const PAUSE_MS = 120;
const LONG_MS = 600;
/** From here on it's a sentence, and our team may be who answers it. */
const SENTENCE_WORDS = 3;
const MAX_TYPED = 200;

type Row = SearchRow | WordsRow;
type Group = { id: SearchGroup["id"] | WordsRow["kind"]; rows: Row[] };
type Results = { failed: boolean; people: readonly FoundPerson[]; typed: string };

const NOBODY: readonly FoundPerson[] = [];
const EMPTY: Results = { failed: false, people: NOBODY, typed: "" };

type Props = { known: Known; menu: SchoolMenu; onOpen: () => void; school: SearchSchool };

function useGroupNames(): Record<Group["id"], string> {
  const t = useExtracted();

  return {
    ask: t({
      description: "The field for a question about a school's own numbers, such as attendance.",
      message: "Ask about your school",
    }),
    classes: t({ description: "The groups of students a school teaches.", message: "Classes" }),
    help: t({
      description: "Over what somebody typed, to send it to the people who make the app.",
      message: "Ask the Zoonk team",
    }),
    items: t({ description: "A school's official topics.", message: "Library" }),
    pages: t("Pages"),
    people: t({ id: "schoolPeople", message: "People" }),
    subjects: t("Subjects"),
    work: t({ description: "What a class was given to do.", message: "Work" }),
  };
}

const isWordsRow = (row: Row): row is WordsRow => row.kind === "ask" || row.kind === "help";

/** A sentence, or what nothing answers, may be for our own numbers or for our team. */
function addWordsRows({
  groups,
  isAsking,
  isUnknown,
  text,
}: {
  groups: Group[];
  /** Whether this person may ask about the school's numbers. */
  isAsking: boolean;
  isUnknown: boolean;
  text: string;
}): Group[] {
  const isSentence = text.split(/\s+/u).length >= SENTENCE_WORDS;

  if (text.length < SHORTEST || !(isUnknown || isSentence)) {
    return groups;
  }

  const kinds: WordsRow["kind"][] = isAsking && isSentence ? ["ask", "help"] : ["help"];

  return [
    ...groups,
    ...kinds.map((kind) => ({ id: kind, rows: [{ id: kind, kind, words: text }] })),
  ];
}

function useSearchGroups({
  known: { own, staff },
  library: { isLooking, items, plan },
  menu,
  picked,
  results,
  school,
  text,
}: Pick<Props, "known" | "menu" | "school"> & {
  library: LibrarySaid;
  picked: ClassTask | null;
  results: Results;
  text: string;
}): Group[] {
  const locale = useAppLocale();
  const today = useTodayInZone(school.timeZone);
  const words = staff?.words ?? null;
  const classes = staff?.classes ?? [];

  const classTasks = useClassTasks({ canWriteFamilies: school.keepsRecords, words });
  const pageTasks = usePageTasks({ menu, school });
  const ownPages = useOwnPages(own?.words ?? null);

  if (menu.isStudent) {
    return buildOwnGroups({ own, pageTasks: ownPages, text });
  }

  if (picked) {
    return listTaskClasses({ classes, task: picked, text });
  }

  const groups: Group[] = buildGroups({
    classTasks,
    classes,
    items,
    locale,
    pageTasks,
    people: results.typed === text ? results.people : NOBODY,
    plan,
    text,
    today,
  });

  return addWordsRows({
    groups,
    // What it wants is a plan, and nothing about it is a question.
    isAsking: staff?.asks === true && canAsk(menu.areas ?? {}) && !(plan && items.length > 0),
    isUnknown: groups.length === 0 && !isLooking,
    text,
  });
}

type Shown = { library: LibrarySaid; results: Results; typed: string };

/**
 * What's shown is always for the words it was found for. While the next ones are looked up the rows stay
 * as they were, so none moves under a finger, and Enter waits for them.
 */
function useSettledText({ library, results, typed }: Shown) {
  const isSettled = typed.length < SHORTEST || results.typed === typed;
  const isLong = useTakingLong({ active: !isSettled, afterMs: LONG_MS });
  // A plan goes over every page, so they wait for each other.
  const isShown = (isSettled || isLong) && !(library.plan && library.isLooking);
  const [last, setLast] = useState<Shown>({ library, results, typed });

  const isNew =
    last.typed !== typed || last.results !== results || last.library.items !== library.items;

  if (isShown && isNew) {
    setLast({ library, results, typed });
  }

  return { isShown, ...(isShown ? { library, results, typed } : last) };
}

function Palette({ known, menu, onOpen: onOpened, school }: Props) {
  const t = useExtracted();
  const names = useGroupNames();
  const isStudent = menu.isStudent ?? false;
  const [picked, setPicked] = useState<ClassTask | null>(null);

  const search = useCallback(
    async (typed: string): Promise<Results> => {
      if (isStudent) {
        return { ...EMPTY, typed };
      }

      const people = await lookForPeople({ schoolId: school.id, typed });
      return { failed: !people, people: people ?? NOBODY, typed };
    },
    [isStudent, school.id],
  );

  const { closePalette, isOpen, open, query, results, returnFocusRef, setQuery } =
    useCommandPaletteSearch<Results>({
      debounceMs: isStudent ? 0 : PAUSE_MS,
      emptyResults: EMPTY,
      minQueryLength: SHORTEST,
      onSearch: search,
    });

  const typed = query.trim();
  const library = useLibrarySaid({ menu, school, staff: known.staff, typed });
  const settled = useSettledText({ library, results, typed });
  const isReady = settled.isShown || picked !== null || isStudent;
  const text = isReady ? typed : settled.typed;

  const groups = useSearchGroups({
    known,
    library: settled.library,
    menu,
    picked,
    results: settled.results,
    school,
    text,
  });

  const close = () => {
    closePalette();
    setPicked(null);
  };

  useEffect(
    () =>
      listenForCommandPaletteOpen((initial) => {
        open();
        onOpened();

        if (initial) {
          setQuery(initial);
        }
      }),
    [onOpened, open, setQuery],
  );

  const status = [
    settled.results.failed &&
      settled.results.typed === text &&
      t("Couldn’t look for people. Try again."),
    groups.length === 0 &&
      ((isStudent && known.own) || picked) &&
      isReady &&
      text !== "" &&
      t("Nothing found. Try other words."),
  ].find(Boolean);

  return (
    <CommandDialog
      finalFocus={returnFocusRef}
      onOpenChange={(next) => !next && close()}
      open={isOpen}
    >
      <CommandDialogTitle>{t("Search or ask")}</CommandDialogTitle>
      <CommandDialogDescription>
        {t("Go to a page, run an action or ask a question.")}
      </CommandDialogDescription>
      <Command
        autoHighlight="always"
        inline
        items={groups.map(({ id, rows }) => ({ id, items: rows }))}
        itemToStringValue={(row: Row) => row.id}
        mode="none"
        onValueChange={(value, { reason }) => {
          // A pressed row fills the field with its own name, and what was typed is what it was found by.
          if (reason !== "item-press") {
            setQuery(value);
          }
        }}
        open
        value={query}
      >
        <CommandInput
          aria-label={picked?.label ?? t("Search or ask")}
          cancelLabel={t("Cancel")}
          key={picked?.id}
          maxLength={MAX_TYPED}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !isReady) {
              event.preventBaseUIHandler();
              event.preventDefault();
            }

            if (event.key === "Backspace" && query === "") {
              setPicked(null);
            }
          }}
          placeholder={picked?.label ?? t("Search or ask…")}
        />
        <CommandList
          after={
            <>
              <p className="text-muted-foreground px-5 pb-4 text-sm empty:hidden" role="status">
                {status}
              </p>
              {groups.some(({ id }) => id === "items") && (
                <div className="px-5 pb-4 empty:hidden">
                  <ListCredits items={settled.library.items} />
                </div>
              )}
            </>
          }
        >
          {groups.map(({ id, rows }) => (
            <CommandGroup items={rows} key={id}>
              <CommandGroupLabel>{picked ? t("Which class?") : names[id]}</CommandGroupLabel>
              <CommandCollection>
                {(row: Row) =>
                  isWordsRow(row) ? (
                    <WordsOption key={row.id} onOpen={close} row={row} />
                  ) : (
                    <SearchOption
                      key={row.id}
                      onOpen={close}
                      onPick={({ task }) => {
                        setPicked(task);
                        setQuery("");
                      }}
                      row={row}
                    />
                  )
                }
              </CommandCollection>
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
      <CommandKeyHints close={t("close")} move={t("move")} open={t("open")} />
    </CommandDialog>
  );
}

/** Each page starts with the box closed and empty, and keeps what the box knows. */
export default function SearchDialog({ menu, school }: Pick<Props, "menu" | "school">) {
  const pathname = usePathname();
  const page = `${pathname}?${useSearchParams().toString()}`;

  const { known, refresh } = useSearchStart({
    isStudent: menu.isStudent ?? false,
    schoolId: school.id,
  });

  const read = useCallback(() => void refresh(), [refresh]);
  return <Palette key={page} known={known} menu={menu} onOpen={read} school={school} />;
}
