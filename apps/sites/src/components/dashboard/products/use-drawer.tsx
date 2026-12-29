"use client";

import { publishChangeAction, publishPagePartAction } from "@/lib/dashboard/change-actions";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { type TeamProduct, type TeamProductUse } from "@zoonk/core/brands/products/team-products";
import { TextField } from "@zoonk/editor/changes/text-field";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { Label } from "@zoonk/ui/components/label";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { PartDrawer } from "../courses/part-drawer";
import { type SheetState } from "../courses/use-sheets";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";

type Words = { line: string | null; title: string | null; topicId: string | null };

function clean({ line, title, topicId }: Words): Words {
  return { line: line?.trim() || null, title: title?.trim() || null, topicId };
}

function toWords(use?: TeamProductUse): Words {
  return {
    line: use?.words?.line ?? null,
    title: use?.words?.title ?? null,
    topicId: use?.topicId ?? null,
  };
}

/** Which topic's courses the product's page shows beside it. */
function TopicField({
  onChange,
  onTake,
  topics,
  value,
}: Pick<TeamProduct, "topics"> & {
  onChange: (topicId: string | null) => void;
  /** Takes the one someone else picked meanwhile. */
  onTake?: () => void;
  value: string | null;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {t({
          description:
            "Which topic's courses show beside something people do with a product, on its page.",
          message: "Courses shown with it",
        })}
      </Label>
      <NativeSelect
        id={id}
        onChange={(event) => onChange(event.target.value || null)}
        value={value ?? ""}
      >
        <NativeSelectOption value="">
          {t({ description: "No course shows.", id: "noCourse", message: "None" })}
        </NativeSelectOption>
        {topics.map((topic) => (
          <NativeSelectOption key={topic.id} value={topic.id}>
            {topic.name ?? topic.elsewhere}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {onTake && <TheirChange onTake={onTake} />}
    </div>
  );
}

/** Something people do with a product, in one language: one its page has, or a new one. */
export function UseDrawer({
  language,
  onRemove,
  productId,
  sheet,
  topics,
  use,
}: Pick<TeamProduct, "language" | "topics"> & {
  onRemove: (id: string) => void;
  productId: string;
  sheet: SheetState;
  use?: TeamProductUse;
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  const saved = toWords(use);
  const { edit, isTheirs, keep, ready, set, takeTheirs, words } = useDraft<Words>({ clean, saved });
  const isReady = ready.title !== null && Object.keys(set).length > 0;
  const said = { line: ready.line ?? null, title: ready.title ?? null };
  const saysNew = "line" in set || "title" in set;

  const toTheirs = (field: "line" | "title") =>
    isTheirs(field) && { onTake: () => takeTheirs(field), words: saved[field] };

  function send() {
    if (!isReady || publishing) {
      return;
    }

    const added = {
      create: { productId, topicId: words.topicId, words: { [language]: said } },
      model: "ProductUse",
    };

    publish({
      message: use ? t("Updated") : t({ message: "Added" }),
      onPublished: (kept) => {
        if (kept.length > 0) {
          keep(kept.flatMap((field) => (field === "topicId" ? [field] : ["line", "title"])));
        } else {
          sheet.onDone();
        }
      },
      save: (keyOf) =>
        use
          ? publishPagePartAction({
              edits: [
                {
                  id: use.id,
                  model: "ProductUse",
                  set: {
                    ...(saysNew && { [language]: said }),
                    ...("topicId" in set && { topicId: words.topicId }),
                  },
                  was: {
                    ...(saysNew && { [language]: use.words }),
                    ...("topicId" in set && { topicId: use.topicId }),
                  },
                },
              ],
            })
          : publishChangeAction(added, keyOf(added)),
    });
  }

  return (
    <PartDrawer
      busy={publishing}
      footer={
        <>
          {use && (
            <Button
              disabled={publishing}
              onClick={() => onRemove(use.id)}
              size="lg"
              type="button"
              variant="outline"
            >
              {t({
                description: "[company-content] Takes something off a company's page.",
                id: "removeCompanyContent",
                message: "Remove",
              })}
            </Button>
          )}
          <EnterButton busy={publishing} disabled={!isReady} size="lg" type="submit">
            {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
          </EnterButton>
        </>
      }
      onSubmit={send}
      sheet={sheet}
      title={t("What people do with it")}
    >
      <TextField
        label={t({
          description: "Something people do with a product, such as “Get paid on time”.",
          message: "What they do",
        })}
        maxLength={PAGE_LIMITS.label}
        onChange={(title) => edit({ title })}
        placeholder={use?.elsewhere?.title}
        theirs={toTheirs("title")}
        value={words.title ?? ""}
      />
      <TextField
        isLong
        label={t({
          description:
            "A field a person can leave empty: one sentence on how a product helps with this.",
          message: "How it helps (optional)",
        })}
        maxLength={PAGE_LIMITS.line}
        onChange={(line) => edit({ line })}
        placeholder={use?.elsewhere?.line ?? undefined}
        theirs={toTheirs("line")}
        value={words.line ?? ""}
      />
      {topics.length > 0 && (
        <TopicField
          onChange={(topicId) => edit({ topicId })}
          onTake={isTheirs("topicId") ? () => takeTheirs("topicId") : undefined}
          topics={topics}
          value={words.topicId}
        />
      )}
    </PartDrawer>
  );
}
