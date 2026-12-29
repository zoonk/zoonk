"use client";

import { publishChangeAction, publishPagePartAction } from "@/lib/dashboard/change-actions";
import { type BrandAcademy } from "@zoonk/core/brands/academy/get-brand-academy";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { TextField } from "@zoonk/editor/changes/text-field";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { normalizeString } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { PartDrawer } from "./part-drawer";
import { type SheetState } from "./use-sheets";

type Topic = BrandAcademy["topics"][number];

/** A topic's name in one language, for one the page has or a new one. */
export function TopicDrawer({
  language,
  sheet,
  topic,
  topics,
}: {
  language: string;
  sheet: SheetState;
  topic?: Topic;
  topics: readonly Topic[];
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();

  const { edit, isTheirs, set, takeTheirs, was, words } = useDraft<{ name: string | null }>({
    clean: ({ name }) => ({ name: name?.trim() ?? null }),
    saved: { name: topic?.name ?? null },
  });

  const name = words.name?.trim() ?? "";

  const twin = topics.find(
    (other) =>
      other.id !== topic?.id &&
      other.name !== null &&
      normalizeString(other.name) === normalizeString(name),
  );

  const isReady = name !== "" && !twin && Object.keys(set).length > 0;

  return (
    <PartDrawer
      busy={publishing}
      footer={
        <EnterButton busy={publishing} disabled={!isReady} size="lg" type="submit">
          {topic
            ? t("Save")
            : t({ description: "Adds a topic to a company's page.", message: "Add" })}
        </EnterButton>
      }
      onSubmit={() => {
        if (isReady && !publishing) {
          const added = { create: { names: { [language]: name } }, model: "BrandTopic" };

          publish({
            message: topic ? t("Updated") : t("Topic added"),
            onPublished: sheet.onDone,
            save: (keyOf) =>
              topic
                ? publishPagePartAction({
                    edits: [
                      {
                        id: topic.id,
                        model: "BrandTopic",
                        set: { [language]: name },
                        was: { [language]: was.name ?? null },
                      },
                    ],
                  })
                : publishChangeAction(added, keyOf(added)),
          });
        }
      }}
      sheet={sheet}
      title={topic ? t("Rename topic") : t("New topic")}
    >
      <TextField
        label={t({
          description: "[item-name] The name of a company or something it has.",
          id: "itemName",
          message: "Name",
        })}
        maxLength={PAGE_LIMITS.label}
        onChange={(typed) => edit({ name: typed })}
        placeholder={topic?.elsewhere ?? undefined}
        problem={twin && t("You already have this topic.")}
        theirs={isTheirs("name") && { onTake: () => takeTheirs("name"), words: topic?.name }}
        value={words.name ?? ""}
      />
    </PartDrawer>
  );
}
