"use client";

import { PAGE_TEXT_LIMITS } from "@zoonk/core/people/profile/page-limits";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@zoonk/ui/components/input-group";
import { type InterestKind } from "@zoonk/ui/patterns/person-page/interests";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useInterestNames } from "../use-interest-names";
import { RefusedNote, useIsRefused } from "./refused-note";
import { useFoundBrands } from "./use-found-brands";
import { VerbPicker } from "./verb-picker";

export type NewInterest = { line?: string; productId?: string; title: string; verb: InterestKind };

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
export function TypedInterest({
  onAdd,
}: {
  onAdd: (interest: NewInterest, options?: { onRefused: () => void }) => void;
}) {
  const t = useExtracted();
  const examples = useExamples();
  const names = useInterestNames();
  const [verb, setVerb] = useState<InterestKind>("read");
  const [typed, setTyped] = useState("");

  const isRefused = useIsRefused(typed);

  const add = (interest: NewInterest) => {
    // What was refused comes back to be changed, unless they're typing the next one.
    onAdd(interest, { onRefused: () => setTyped((current) => current || interest.title) });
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
          aria-invalid={isRefused || undefined}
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
      {isRefused && <RefusedNote className="-mt-1.5" />}
      <FoundProducts onAdd={add} query={verb === "use" ? typed : ""} />
    </form>
  );
}
