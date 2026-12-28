"use client";

import { PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zoonk/ui/components/input-group";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { INTEREST_ICONS, type InterestKind } from "@zoonk/ui/patterns/person-page/interests";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeString } from "@zoonk/utils/string";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { useInterestNames } from "../use-interest-names";
import {
  type InterestSuggestion,
  readInterestSuggestionsAction,
} from "./interest-suggestions-action";
import { removePageRowAction, savePageInterestAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { useFoundBrands } from "./use-found-brands";
import { VerbPicker } from "./verb-picker";

type NewInterest = { line?: string; productId?: string; title: string; verb: InterestKind };

function useExamples(): Record<InterestKind, string> {
  const t = useExtracted();

  return {
    do: t({
      description: "In the empty field for something somebody does for fun.",
      message: "A sport or a hobby",
    }),
    listen: t({
      description: "In the empty field for something somebody listens to.",
      message: "An artist or a podcast",
    }),
    play: t({
      description: "In the empty field for something somebody plays.",
      message: "A game or an instrument",
    }),
    read: t({
      description: "In the empty field for something somebody reads.",
      message: "A book or a writer",
    }),
    use: t({
      description: "In the empty field for something somebody uses.",
      message: "An app or a tool",
    }),
    watch: t({
      description: "In the empty field for something somebody watches.",
      message: "A show or a film",
    }),
  };
}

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

/** The products we know by that name, so the page of one can show who uses it. */
function FoundProducts({
  onAdd,
  query,
}: {
  onAdd: (interest: NewInterest) => void;
  query: string;
}) {
  const { products } = useFoundBrands(query);

  return (
    products.length > 0 && (
      <ListGroup variant="panel">
        {products.map(({ brand, id, imageUrl, name }) => (
          <ListRowButton
            chevron={false}
            key={id}
            onClick={() => onAdd({ line: brand.name, productId: id, title: name, verb: "use" })}
          >
            <ListRowLeading>
              <ProductMark className="size-6 rounded-md" image={imageUrl} name={name} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing className="font-sans">{brand.name}</ListRowTrailing>
          </ListRowButton>
        ))}
      </ListGroup>
    )
  );
}

/** A kind, then its name; the field empties for the next one. */
function TypedInterest({ onAdd }: { onAdd: (interest: NewInterest) => void }) {
  const t = useExtracted();
  const examples = useExamples();
  const names = useInterestNames();
  const [verb, setVerb] = useState<InterestKind>("read");
  const [typed, setTyped] = useState("");

  const add = (interest: NewInterest) => {
    onAdd(interest);
    setTyped("");
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const title = typed.trim();

        if (title) {
          add({ title, verb });
        }
      }}
    >
      <VerbPicker onChange={setVerb} value={verb} />
      <InputGroup>
        <InputGroupInput
          aria-label={names[verb]}
          autoComplete="off"
          maxLength={PAGE_TEXT_LIMITS.interest}
          onChange={(event) => setTyped(event.target.value)}
          placeholder={examples[verb]}
          value={typed}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton disabled={!typed.trim()} type="submit" variant="outline">
            {t("Add")}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <FoundProducts onAdd={add} query={verb === "use" ? typed : ""} />
    </form>
  );
}

/** Anything typed, or something they already told us. The sheet stays, so several go on in a row. */
export function AddInterestSheet({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const { save } = usePageSave();

  const add = ({ line, productId, title, verb: kind }: NewInterest) => {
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
