"use client";

import { publishPagePartAction } from "@/lib/dashboard/change-actions";
import { type TeamProduct } from "@zoonk/core/brands/products/team-products";
import {
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SortableGrip, SortableList } from "@zoonk/learn/_components/sortable-list";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";
import { useSheets } from "../courses/use-sheets";
import { orderEdit } from "../order-edit";
import { usePublish } from "../use-publish";
import { UseDrawer } from "./use-drawer";

function UseRow({
  canMove,
  language,
  onOpen,
  topic,
  use: { elsewhere, words },
}: {
  canMove: boolean;
  language: string;
  onOpen: () => void;
  topic?: TeamProduct["topics"][number];
  use: TeamProduct["uses"][number];
}) {
  const t = useExtracted();
  const { line, title } = words ?? elsewhere ?? { line: null, title: "" };

  return (
    <div className="flex items-center gap-1.5">
      {canMove && <SortableGrip label={t("Move “{title}”", { title })} />}
      <ListRowButton aria-haspopup="dialog" className="min-w-0 flex-1" onClick={onOpen}>
        <ListRowBody lang={words ? language : undefined}>
          <ListRowContent>
            <ListRowTitle className={cn(!words && "text-muted-foreground")}>{title}</ListRowTitle>
            {line && <ListRowDescription>{line}</ListRowDescription>}
          </ListRowContent>
          {topic && (
            <ListRowTrailing className="font-sans">{topic.name ?? topic.elsewhere}</ListRowTrailing>
          )}
        </ListRowBody>
      </ListRowButton>
    </div>
  );
}

/** What people do with a product, each opening its words and the topic whose courses teach it. */
export function ProductUses({
  language,
  productId,
  saved,
  topics,
}: Pick<TeamProduct, "language" | "topics"> & { productId: string; saved: TeamProduct["uses"] }) {
  const t = useExtracted();
  const { publish } = usePublish();
  const [uses, draw] = useOptimistic(saved);
  const { open, sheets } = useSheets<{ useId: string | null }>();
  const title = t("What people do with it");

  function reorder(ids: readonly string[]) {
    const [edit] = orderEdit({
      id: productId,
      model: "Product",
      op: "setUses",
      saved: uses.map(({ id }) => id),
      wanted: ids,
    });

    if (edit) {
      publish({
        message: t("New order saved"),
        onStart: () => draw(ids.flatMap((id) => uses.find((use) => use.id === id) ?? [])),
        save: () => publishPagePartAction({ edits: [edit] }),
      });
    }
  }

  function remove(id: string) {
    const use = uses.find((row) => row.id === id);

    publish({
      message: t({ description: "Once something left a company's page.", message: "Removed" }),
      onStart: () => draw(uses.filter((row) => row !== use)),
      save: () =>
        publishPagePartAction({
          edits: [
            { id, model: "ProductUse", remove: true, was: { [language]: use?.words ?? null } },
          ],
        }),
    });
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      {uses.length > 0 && (
        <SortableList
          items={uses.map(({ elsewhere, id, words }) => ({
            id,
            label: (words ?? elsewhere)?.title ?? "",
          }))}
          label={title}
          onReorder={reorder}
          renderItem={({ id }) => {
            const use = uses.find((row) => row.id === id);

            return (
              use && (
                <UseRow
                  canMove={uses.length > 1}
                  language={language}
                  onOpen={() => open({ useId: id })}
                  topic={topics.find((row) => row.id === use.topicId)}
                  use={use}
                />
              )
            );
          }}
          variant="rows"
        />
      )}
      <Button
        aria-haspopup="dialog"
        className="self-start"
        edge="start"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => open({ useId: null })}
        variant="ghost"
      >
        {t({ description: "Adds something people do with a product to its page.", message: "Add" })}
      </Button>
      {sheets.map(({ key, state, subject }) => {
        const use = saved.find(({ id }) => id === subject.useId);

        return (
          (use || subject.useId === null) && (
            <UseDrawer
              key={key}
              language={language}
              onRemove={(id) => {
                state.onDone();
                remove(id);
              }}
              productId={productId}
              sheet={state}
              topics={topics}
              use={use}
            />
          )
        );
      })}
    </PageSection>
  );
}
