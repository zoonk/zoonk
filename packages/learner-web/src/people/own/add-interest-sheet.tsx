"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { INTEREST_ICONS } from "@zoonk/ui/patterns/person-page/interests";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import {
  type InterestSuggestion,
  readInterestSuggestionsAction,
} from "./interest-suggestions-action";
import { removePageRowAction, savePageInterestAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { type NewInterest, TypedInterest } from "./typed-interest";

function getKey({ title, verb }: { title: string; verb: string }): string {
  return `${verb}:${normalizeString(title)}`;
}

/** Null while it's read; nothing shows then, since it may turn out empty. */
function useSuggestions(): InterestSuggestion[] {
  const [suggestions, setSuggestions] = useState<InterestSuggestion[]>([]);

  useEffect(() => {
    let isLeft = false;

    void safeAsync(() => readInterestSuggestionsAction()).then(({ data }) => {
      if (data && !isLeft) {
        // What's on the page already as the sheet opens has nothing to offer.
        setSuggestions(data.filter(({ isOnPage }) => !isOnPage));
      }
    });

    return () => {
      isLeft = true;
    };
  }, []);

  return suggestions;
}

/** Something they told us stays theirs alone until they press it. */
function ToldRow({
  onAdd,
  onRemove,
  suggestion,
}: {
  onAdd: (interest: NewInterest) => void;
  onRemove: (id: string) => void;
  suggestion: InterestSuggestion;
}) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const Icon = INTEREST_ICONS[suggestion.verb];
  const added = page.interests.find((row) => getKey(row) === getKey(suggestion));

  return (
    <ListRowButton
      aria-pressed={Boolean(added)}
      chevron={false}
      onClick={() => (added ? onRemove(added.id) : onAdd(suggestion))}
    >
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{suggestion.title}</ListRowTitle>
      </ListRowContent>
      {added ? (
        <ListRowTrailing className="font-sans">
          {t({
            description: "A switch: whether others see this on somebody's page.",
            message: "On your page",
          })}
          <DoneMark />
        </ListRowTrailing>
      ) : (
        <RowPlus />
      )}
    </ListRowButton>
  );
}

/** What they told us before, for them alone. Nothing shows until there's something. */
function Told({
  onAdd,
  onRemove,
}: {
  onAdd: (interest: NewInterest) => void;
  onRemove: (id: string) => void;
}) {
  const t = useExtracted();
  const suggestions = useSuggestions();

  if (suggestions.length === 0) {
    return null;
  }

  return (
    <PageSection className="gap-1">
      <PageSectionHeader>
        <PageSectionTitle>
          {t({
            description:
              "Over things somebody told Zoonk about themselves, which they can add to their page.",
            message: "From what you told Zoonk",
          })}
        </PageSectionTitle>
        <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
          <LockIcon aria-hidden="true" className="size-3.5" />
          {t({
            description: "Beside something on one's own page that nobody else can see.",
            message: "Only you see this",
          })}
        </span>
      </PageSectionHeader>
      <ListGroup>
        {suggestions.map((suggestion) => (
          <ToldRow
            key={getKey(suggestion)}
            onAdd={onAdd}
            onRemove={onRemove}
            suggestion={suggestion}
          />
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Anything typed, or something they already told us. The sheet stays, so several go on in a row. */
export function AddInterestSheet({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const { save } = usePageSave();

  const add = (
    { line, productId, title, verb: kind }: NewInterest,
    options?: { onRefused: () => void },
  ) => {
    const id = crypto.randomUUID();

    save({
      action: () =>
        savePageInterestAction({
          isNew: true,
          row: { id, line: line ?? null, productId: productId ?? null, title, verb: kind },
        }),
      edit: (page) => ({
        ...page,
        interests: [
          ...page.interests,
          {
            id,
            isOnProductPage: false,
            isShown: true,
            line: line ?? null,
            product: null,
            productId: productId ?? null,
            title,
            verb: kind,
          },
        ],
      }),
      onRefused: options?.onRefused,
      typed: [title],
    });
  };

  const remove = (id: string) =>
    save({
      action: () => removePageRowAction({ id, section: "interests" }),
      edit: (page) => ({ ...page, interests: page.interests.filter((row) => row.id !== id) }),
    });

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup initialFocus={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Over the ways to add an interest to one's own page.",
              message: "Add to your page",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-7 pt-2">
          <TypedInterest onAdd={add} />
          <Told onAdd={add} onRemove={remove} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
