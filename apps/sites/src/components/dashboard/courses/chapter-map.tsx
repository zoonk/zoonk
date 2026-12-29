"use client";

import { useDraft } from "@/components/dashboard/use-draft";
import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { TextField } from "@zoonk/editor/changes/text-field";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { usePublish } from "../use-publish";
import { PartDrawer } from "./part-drawer";
import { type SheetState } from "./use-sheets";

type ChapterMap = NonNullable<BrandCourseDetail["chapters"][number]["map"]>;
type Structure = ChapterMap["structure"];
type Branch = Structure["branches"][number];

const MAX_WORDS = 300;
const MAX_TEXT = 1200;

function isComplete({ branches, centralIdea, comparison, summary, title }: Structure): boolean {
  return [
    centralIdea,
    summary,
    title,
    ...branches.flatMap((branch) => [branch.title, branch.explanation, ...branch.points]),
    ...(comparison
      ? [comparison.title, ...comparison.columns.flatMap(({ name, points }) => [name, ...points])]
      : []),
  ].every((text) => text.trim() !== "");
}

function Group({ children, label }: { children: React.ReactNode; label: string }) {
  const id = useId();

  return (
    <div aria-labelledby={id} className="flex flex-col gap-4 border-t pt-5" role="group">
      <p className="text-sm font-medium" id={id}>
        {label}
      </p>
      {children}
    </div>
  );
}

function Points({
  onChange,
  points,
}: {
  onChange: (points: string[]) => void;
  points: readonly string[];
}) {
  const t = useExtracted();

  return points.map((point, index) => (
    <TextField
      // oxlint-disable-next-line react/no-array-index-key -- A map keeps how many points it has, in place.
      key={index}
      label={t({
        description: "[map-point] One point of a chapter's map, by its number.",
        message: "Point {number, number}",
        values: { number: index + 1 },
      })}
      maxLength={MAX_WORDS}
      onChange={(text) => onChange(points.with(index, text))}
      value={point}
    />
  ));
}

function BranchFields({
  branch,
  number,
  onChange,
}: {
  branch: Branch;
  number: number;
  onChange: (change: Partial<Branch>) => void;
}) {
  const t = useExtracted();

  return (
    <Group label={t("Branch {number, number}", { number })}>
      <TextField
        label={t({ description: "What one branch of a mind map is called.", message: "Title" })}
        maxLength={MAX_WORDS}
        onChange={(title) => onChange({ title })}
        value={branch.title}
      />
      <TextField
        isLong
        label={t({
          description: "What people read about one branch of a mind map.",
          message: "What it says",
        })}
        maxLength={MAX_TEXT}
        onChange={(explanation) => onChange({ explanation })}
        value={branch.explanation}
      />
      <Points onChange={(points) => onChange({ points })} points={branch.points} />
    </Group>
  );
}

/** Everything a chapter's mind map says. It keeps its shape, since its words are what people read. */
export function ChapterMapDrawer({ map, sheet }: { map: ChapterMap; sheet: SheetState }) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const saved = { structure: map.structure };
  const { edit, isTheirs, set, takeTheirs, was, words } = useDraft({ saved });
  const { structure } = words;
  const { branches, comparison } = structure;
  const isReady = Object.keys(set).length > 0 && isComplete(structure);
  const write = (change: Partial<Structure>) => edit({ structure: { ...structure, ...change } });

  return (
    <PartDrawer
      busy={publishing}
      footer={
        <>
          <EnterButton busy={publishing} disabled={!isReady} size="lg" type="submit">
            {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
          </EnterButton>
          <Button
            disabled={publishing}
            onClick={() =>
              publish({
                message: t("Mind map deleted"),
                onPublished: sheet.onDone,
                save: () =>
                  publishEditAction({
                    id: map.id,
                    model: "ChapterMindMap",
                    remove: true,
                    was: saved,
                  }),
              })
            }
            size="lg"
            variant="outline"
          >
            {t("Delete the mind map")}
          </Button>
        </>
      }
      onSubmit={() => {
        if (isReady && !publishing) {
          publish({
            message: t("Updated"),
            onPublished: sheet.onDone,
            save: () => publishEditAction({ id: map.id, model: "ChapterMindMap", set, was }),
          });
        }
      }}
      sheet={sheet}
      title={t({
        description: "A drawing of a chapter's main ideas and how they connect.",
        message: "Mind map",
      })}
    >
      {map.hasPicture && (
        <p className="text-muted-foreground text-sm">
          {t("Once you change it, people read these words instead of the drawing.")}
        </p>
      )}
      <TextField
        label={t({ description: "What one branch of a mind map is called.", message: "Title" })}
        maxLength={MAX_WORDS}
        onChange={(title) => write({ title })}
        value={structure.title}
      />
      <TextField
        isLong
        label={t("Main idea")}
        maxLength={MAX_TEXT}
        onChange={(centralIdea) => write({ centralIdea })}
        value={structure.centralIdea}
      />
      {branches.map((branch, index) => (
        <BranchFields
          branch={branch}
          // oxlint-disable-next-line react/no-array-index-key -- A map keeps its branches, in place.
          key={index}
          number={index + 1}
          onChange={(change) => write({ branches: branches.with(index, { ...branch, ...change }) })}
        />
      ))}
      {comparison && (
        <Group label={t("Comparison")}>
          <TextField
            label={t("What it compares")}
            maxLength={MAX_WORDS}
            onChange={(title) => write({ comparison: { ...comparison, title } })}
            value={comparison.title}
          />
          {comparison.columns.map((column, index) => {
            const change = (next: Partial<typeof column>) =>
              write({
                comparison: {
                  ...comparison,
                  columns: comparison.columns.with(index, { ...column, ...next }),
                },
              });

            return (
              // oxlint-disable-next-line react/no-array-index-key -- A map keeps its columns, in place.
              <Group key={index} label={t("Column {number, number}", { number: index + 1 })}>
                <TextField
                  label={t({
                    description: "[item-name] The name of a company or something it has.",
                    id: "itemName",
                    message: "Name",
                  })}
                  maxLength={MAX_WORDS}
                  onChange={(name) => change({ name })}
                  value={column.name}
                />
                <Points onChange={(points) => change({ points })} points={column.points} />
              </Group>
            );
          })}
        </Group>
      )}
      <TextField
        isLong
        label={t("In short")}
        maxLength={MAX_TEXT}
        onChange={(summary) => write({ summary })}
        value={structure.summary}
      />
      {isTheirs("structure") && <TheirChange onTake={() => takeTheirs("structure")} />}
    </PartDrawer>
  );
}
