"use client";

import { type seeSituationPage } from "@zoonk/core/practice/situations";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Page = z.output<typeof seeSituationPage.output>["page"];

export type Field = {
  /** The page with these words in place, or null when they don't fit it. */
  change: (words: string) => Page | null;
  label: string;
  /** What people still have there, while the change waits for its test. */
  now?: string;
  words: string;
};

/** What people still have there, while the change waits for its test. */
export function StillHave({ words }: { words: string }) {
  const t = useExtracted();

  return (
    <dd className="text-muted-foreground text-sm wrap-break-word whitespace-pre-line">
      {t({
        description:
          "Under a line somebody changed on the page of a conversation people practice. {words} is the line as people still have it.",
        message: "People still have: {words}",
        values: { words },
      })}
    </dd>
  );
}

/** Each part of the page over its words, with the pencil that changes it. */
export function Fields({
  fields,
  onEdit,
}: {
  fields: readonly Field[];
  onEdit: (field: Field) => void;
}) {
  const t = useExtracted();

  return (
    <dl className="flex flex-col">
      {fields.map((field) => (
        <div
          className="border-border grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t py-4"
          key={field.label + field.words}
        >
          <dt className="text-muted-foreground text-sm">{field.label}</dt>
          <dd className="leading-7 wrap-break-word whitespace-pre-line">{field.words}</dd>
          {field.now !== undefined && <StillHave words={field.now} />}
          <dd className="col-start-2 row-span-2 row-start-1">
            <Button
              aria-label={t({
                description:
                  "Names a button that changes one part of a conversation to practice. {what} is the part, such as “What they want”.",
                message: "Change: {what}",
                values: { what: field.label },
              })}
              edge="end"
              icon={<PencilIcon aria-hidden="true" />}
              onClick={() => onEdit(field)}
              size="icon-sm"
              variant="ghost"
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One line of it until it opens. One that waits for its test is open, so nobody misses it. */
export function Secret({
  fields,
  onEdit,
}: {
  fields: readonly Field[];
  onEdit: (field: Field) => void;
}) {
  const [hides] = fields;

  return (
    <Collapsible defaultOpen={fields.some(({ now }) => now !== undefined)}>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
        <ListRowContent>
          <ListRowTitle className="line-clamp-1">{hides?.words}</ListRowTitle>
        </ListRowContent>
        <FoldChevron />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <Fields fields={fields} onEdit={onEdit} />
      </CollapsibleContent>
    </Collapsible>
  );
}
