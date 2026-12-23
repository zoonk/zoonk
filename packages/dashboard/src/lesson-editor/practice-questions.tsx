"use client";

import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { FoldChevron } from "@zoonk/ui/components/collapsible";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type BlocksProps, ContentBlocks } from "./content-blocks";
import { type Edit, readText } from "./content-paths";
import { type LessonMissing } from "./draft-checks";
import { type QuestionView } from "./draft-views";
import { isBlank } from "./layout";
import { readPracticeBlocks } from "./practice-layout";

function toName({ content }: QuestionView): string {
  return withoutBold(readText(content, ["question"]) || readText(content, ["statement"]));
}

function QuestionRow({
  isOpen,
  onToggle,
  view,
}: {
  isOpen: boolean;
  onToggle: () => void;
  view: QuestionView;
}) {
  const t = useExtracted();

  return (
    <ListRowButton aria-expanded={isOpen} chevron={false} onClick={onToggle}>
      <ListRowContent>
        <ListRowTitle>{toName(view) || t("New question")}</ListRowTitle>
      </ListRowContent>
      <FoldChevron />
    </ListRowButton>
  );
}

function OpenQuestion({
  onDelete,
  onEdit,
  view,
  ...props
}: Pick<BlocksProps, "askFor" | "canEdit" | "language" | "missing" | "onEdit"> & {
  onDelete: () => void;
  view: QuestionView;
}) {
  const t = useExtracted();
  const { content, live } = view;

  const blocks = readPracticeBlocks(view).filter(
    (block) => !live || block.kind !== "line" || !block.line.isOptional || !isBlank(block.line),
  );

  return (
    <div
      className="mt-1 mb-5 flex flex-col gap-4 rounded-2xl border p-5 leading-7 sm:p-7"
      lang={props.language}
    >
      {live?.picture && (
        // oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized.
        <img alt="" className="w-full rounded-xl border" src={live.picture} />
      )}
      <ContentBlocks
        {...props}
        blocks={blocks}
        conflicts={view.conflicts}
        live={live?.content ?? null}
        onEdit={(edit: Edit) => onEdit(() => edit(content))}
      />
      {props.canEdit && (
        <Button
          className="self-start"
          icon={<Trash2Icon aria-hidden="true" />}
          onClick={onDelete}
          variant="outline"
        >
          {t("Delete this question")}
        </Button>
      )}
    </div>
  );
}

/** What practice and review ask about the lesson, besides the questions its own screens ask. */
export function PracticeQuestions({
  askFor,
  canEdit,
  language,
  missing,
  onAdd,
  onDelete,
  onEdit,
  views,
}: Pick<BlocksProps, "canEdit" | "language"> & {
  askFor: (view: QuestionView) => BlocksProps["askFor"];
  missing: LessonMissing | null;
  onAdd: () => string;
  onDelete: (view: QuestionView) => void;
  onEdit: (view: QuestionView, edit: Edit) => void;
  views: readonly QuestionView[];
}) {
  const t = useExtracted();
  const [opened, setOpened] = useState<string | null>(null);

  if (views.length === 0 && !canEdit) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Practice questions")}</PageSectionTitle>
      <div className="flex flex-col items-start gap-4">
        {views.length > 0 && (
          <ListGroup as="ul" className="w-full">
            {views.map((view) => {
              const lacks =
                missing?.kind === "practice" && missing.key === view.key ? missing.missing : null;

              const isOpen = opened === view.key || lacks !== null;

              return (
                <li key={view.key}>
                  <QuestionRow
                    isOpen={isOpen}
                    onToggle={() => setOpened(isOpen ? null : view.key)}
                    view={view}
                  />
                  {isOpen && (
                    <OpenQuestion
                      askFor={askFor(view)}
                      canEdit={canEdit}
                      language={language}
                      missing={lacks}
                      onDelete={() => onDelete(view)}
                      onEdit={(edit) => onEdit(view, edit)}
                      view={view}
                    />
                  )}
                </li>
              );
            })}
          </ListGroup>
        )}
        {canEdit && (
          <Button
            icon={<PlusIcon aria-hidden="true" />}
            onClick={() => setOpened(onAdd())}
            size="lg"
            variant="outline"
          >
            {t("Add a question")}
          </Button>
        )}
      </div>
    </PageSection>
  );
}
