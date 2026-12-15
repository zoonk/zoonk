"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  COMMAND_GROUP_LABEL_CLASS,
  Command,
  CommandCollection,
  CommandGroup,
  CommandGroupLabel,
  CommandList,
  CommandOption,
  CommandSearchField,
} from "@zoonk/ui/components/command";
import { Drawer, DrawerHeader, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Kbd } from "@zoonk/ui/components/kbd";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { PickMark } from "../_components/answer-pick-mark";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { StatusRegion } from "../_components/status-region";
import { CHOICE_PICKED_ROW_CLASS } from "../onboarding/choice-styles";
import { type CountryChoice, type SuggestedCountry } from "./country-choice";
import { foundNoCountry, matchesCountry } from "./country-search";
import { useCountryCatalog } from "./use-country-catalog";

type PickerRow = { country: CountryChoice; home: boolean; key: string; label: string };

type PickerGroup = { id: string; items: PickerRow[]; label: string | null };

const SKELETON_ROWS = 6;

function PickerOption({
  onPick,
  row,
  selected,
}: {
  onPick: (country: CountryChoice) => void;
  row: PickerRow;
  selected: boolean;
}) {
  const t = useExtracted();

  return (
    <CommandOption
      aria-label={
        row.home
          ? t({
              description: "Spoken only. {country} is a country's name.",
              message: "{country}, where you live",
              values: { country: row.label },
            })
          : undefined
      }
      aria-selected={selected}
      className={cn(
        LIST_ROW_INTERACTIVE_CLASS,
        CHOICE_PICKED_ROW_CLASS,
        "group/country pointer-fine:data-active:aria-[selected=false]:before:bg-muted/70 in-data-navigating:data-active:aria-[selected=false]:before:bg-muted/70 cursor-pointer items-center before:transition-none",
      )}
      onClick={() => onPick(row.country)}
      render={(props, { highlighted }) => (
        <div
          {...props}
          data-active={highlighted || undefined}
          data-highlighted={selected || undefined}
        />
      )}
      value={row}
    >
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{row.label}</ListRowTitle>
        </ListRowContent>
        {row.home && (
          <ListRowTrailing className="font-sans">
            {t({
              description:
                "Tag beside the country the learner said they live in, in a list of countries",
              message: "You live here",
            })}
          </ListRowTrailing>
        )}
      </ListRowBody>
      <Kbd
        aria-hidden="true"
        className="invisible hidden shrink-0 group-data-active/country:visible in-data-navigating:inline-flex pointer-fine:inline-flex"
      >
        ⏎
      </Kbd>
      <PickMark kind="radio" layout="row" picked={selected} />
    </CommandOption>
  );
}

/** Spoken as the search changes, so a screen reader hears how many rows it left. */
function ResultCount({ count }: { count: number }) {
  const t = useExtracted();

  return count === 0
    ? t("No country found")
    : t("{count, plural, one {# country} other {# countries}}", { count });
}

function CatalogState({ onRetry, status }: { onRetry: () => void; status: "failed" | "loading" }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col px-6 pb-4 sm:px-3.5">
      <p className={COMMAND_GROUP_LABEL_CLASS}>{t("All countries")}</p>

      {status === "loading" ? (
        Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <div className="min-h-control flex items-center sm:px-2.5" key={index}>
            <Skeleton className="h-4 w-36 rounded" />
          </div>
        ))
      ) : (
        <p className="text-muted-foreground flex flex-wrap items-center gap-x-1 py-2 text-sm sm:px-2.5">
          {t("Couldn't load the list.")}
          <Button onClick={onRetry} type="button" variant="link">
            {t("Try again")}
          </Button>
        </p>
      )}
    </div>
  );
}

/** What the list says when it has no rows to show: nothing found, or the full list not here yet. */
function ListState({
  catalog,
  noCountry,
}: {
  catalog: ReturnType<typeof useCountryCatalog>;
  noCountry: boolean;
}) {
  const t = useExtracted();

  return (
    <>
      {noCountry && (
        <p className="text-muted-foreground px-6 py-6 text-center text-sm">
          {t("No country found")}
        </p>
      )}
      {catalog.status !== "ready" && (
        <CatalogState onRetry={catalog.retry} status={catalog.status} />
      )}
    </>
  );
}

function CountryGroups({
  groups,
  onPick,
  value,
}: {
  groups: PickerGroup[];
  onPick: (country: CountryChoice) => void;
  value: string | null;
}) {
  return groups.map((group) => (
    <CommandGroup className="overflow-visible sm:p-0" items={group.items} key={group.id}>
      {group.label && <CommandGroupLabel className="sm:px-0">{group.label}</CommandGroupLabel>}
      <ListGroup>
        <CommandCollection>
          {(row: PickerRow) => (
            <PickerOption
              key={row.key}
              onPick={onPick}
              row={row}
              selected={row.country.code === value}
            />
          )}
        </CommandCollection>
      </ListGroup>
    </CommandGroup>
  ));
}

/**
 * A sheet on a phone and a centered dialog on a computer: the title with its ✕, the search field,
 * then the list. Picking a row hands it to `onPick` and leaves the picker open: the caller closes
 * it, or keeps it open while it asks to confirm or shows why the save failed (`children`, under
 * the search field). A pointer starts in the field; touch starts on the list, so the keyboard
 * doesn't cover the suggestions until the learner taps the field.
 */
export function CountryPicker({
  children,
  finalFocus,
  language,
  onOpenChange,
  onPick,
  open,
  suggested,
  title,
  value,
}: {
  children?: React.ReactNode;
  finalFocus?: React.ComponentProps<typeof DrawerPopup>["finalFocus"];
  /** The list's names and lesson varieties: a goal's language for its content, else the app's. */
  language: string;
  onOpenChange: (open: boolean) => void;
  onPick: (country: CountryChoice) => void;
  open: boolean;
  suggested: readonly SuggestedCountry[];
  title: string;
  value: string | null;
}) {
  const t = useExtracted();
  const [navigating, setNavigating] = useState(false);
  const [query, setQuery] = useState("");
  const popupRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const catalog = useCountryCatalog({ enabled: open, language });
  const searching = query.trim() !== "";

  const homeCode = suggested.find((country) => country.tag === "home")?.code;

  const toRows = (group: string, countries: readonly CountryChoice[]) =>
    countries.map((country): PickerRow => ({
      country,
      home: country.code === homeCode,
      key: `${group}-${country.code}`,
      label: country.name,
    }));

  const groups: PickerGroup[] = searching
    ? [
        {
          id: "results",
          items: toRows(
            "result",
            (catalog.countries ?? suggested).filter(({ name }) => matchesCountry({ name, query })),
          ),
          label: null,
        },
      ]
    : [
        { id: "suggested", items: toRows("suggested", suggested), label: t("Suggested") },
        {
          id: "all",
          items: toRows(
            "all",
            (catalog.countries ?? []).filter(
              ({ code }) => !suggested.some((choice) => choice.code === code),
            ),
          ),
          label: t("All countries"),
        },
      ].filter((group) => group.items.length > 0);

  const results = searching ? (groups[0]?.items.length ?? 0) : null;
  const noCountry = foundNoCountry({ found: results ?? 0, searching, status: catalog.status });

  const changeOpen = (next: boolean) => {
    if (!next) {
      setQuery("");
    }

    onOpenChange(next);
  };

  return (
    <Drawer onOpenChange={changeOpen} open={open}>
      <DrawerPopup
        className="h-[80dvh] pb-4 sm:h-auto"
        finalFocus={finalFocus}
        initialFocus={() =>
          globalThis.matchMedia("(pointer: fine)").matches ? inputRef.current : popupRef.current
        }
        ref={popupRef}
      >
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>

        <Command
          autoHighlight
          inline
          itemToStringValue={(row: PickerRow) => row.label}
          items={groups}
          mode="none"
          onItemHighlighted={(_item, { reason }) => setNavigating(reason === "keyboard")}
          onValueChange={setQuery}
          open
          value={query}
        >
          <div className="shrink-0 px-6 pt-2 pb-3">
            <CommandSearchField
              aria-label={t("Search countries")}
              placeholder={t("Search countries")}
              ref={inputRef}
            />
          </div>

          {children && <div className="shrink-0 px-6 pb-2">{children}</div>}

          {/* One box of a set height on a computer, so the dialog doesn't resize as a search narrows the list. */}
          <div className="flex min-h-0 flex-1 flex-col sm:h-[min(60vh,28rem)] sm:flex-initial">
            <CommandList
              data-navigating={navigating || undefined}
              after={<ListState catalog={catalog} noCountry={noCountry} />}
              className="px-6 pb-[env(safe-area-inset-bottom)] sm:px-6"
            >
              <CountryGroups groups={groups} onPick={onPick} value={value} />
            </CommandList>
          </div>
        </Command>

        <StatusRegion className="sr-only">
          {results !== null && (results > 0 || noCountry) && <ResultCount count={results} />}
        </StatusRegion>
      </DrawerPopup>
    </Drawer>
  );
}
