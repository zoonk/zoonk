"use client";

import { type LessonSourceChoice } from "@zoonk/core/brands/courses/find-lesson-sources";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { ListLoadError } from "@zoonk/learn/_components/list-load-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { safeAsync } from "@zoonk/utils/error";
import { BookOpenCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useId, useState } from "react";
import { type ScreenView } from "./draft-views";
import { type ScreenEdit } from "./draft-writes";
import { useLessonActions } from "./lesson-actions";

const WAIT_FOR_TYPING_MS = 250;
const MAX_PAGE_DIGITS = 5;

/** What the company's own documents have for these words. Null while the first ones are read. */
function useSources({ lessonId, words }: { lessonId: string; words: string }) {
  const { findSources } = useLessonActions();
  const [found, setFound] = useState<LessonSourceChoice[] | "failed" | null>(null);

  useEffect(() => {
    let isCurrent = true;

    const wait = setTimeout(
      async () => {
        const { data } = await safeAsync(() => findSources(lessonId, words));

        if (isCurrent) {
          setFound(data?.status === "ready" ? data.sources : "failed");
        }
      },
      words ? WAIT_FOR_TYPING_MS : 0,
    );

    return () => {
      isCurrent = false;
      clearTimeout(wait);
    };
  }, [findSources, lessonId, words]);

  return found;
}

function PageField({
  onChange,
  page,
}: {
  onChange: (page: number | null) => void;
  page: number | null;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{t("Page (optional)")}</Label>
      <Input
        autoComplete="off"
        className="w-28"
        id={id}
        inputMode="numeric"
        onChange={(event) => {
          const next = Number(event.target.value.replaceAll(/\D/gu, "").slice(0, MAX_PAGE_DIGITS));
          onChange(next > 0 ? next : null);
        }}
        value={page ?? ""}
      />
    </div>
  );
}

function SourceList({
  lessonId,
  onPick,
  onRetry,
  pickedId,
  words,
}: {
  lessonId: string;
  onPick: (source: LessonSourceChoice) => void;
  onRetry: () => void;
  pickedId: string | undefined;
  words: string;
}) {
  const t = useExtracted();
  const found = useSources({ lessonId, words });

  if (found === null) {
    return <Skeleton className="h-28 w-full rounded-xl" />;
  }

  if (found === "failed") {
    return <ListLoadError onRetry={onRetry} />;
  }

  if (found.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {words
          ? t("Nothing in your sources has that name.")
          : t("Add a source first, then type its name here.")}
      </p>
    );
  }

  return (
    <ListGroup variant="panel">
      {found.map((source) => (
        <ListRowButton
          aria-pressed={source.id === pickedId}
          key={source.id}
          onClick={() => onPick(source)}
        >
          <ListRowContent>
            <ListRowTitle>{source.title}</ListRowTitle>
            {source.document && <ListRowDescription>{source.document}</ListRowDescription>}
          </ListRowContent>
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

/** Says which of the company's own documents a screen comes from, which people read under it. */
export function SourcePicker({
  lessonId,
  onChange,
  onClose,
  view: { beside, sourceTitle },
}: {
  lessonId: string;
  onChange: (edit: ScreenEdit) => void;
  onClose: () => void;
  view: ScreenView;
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");
  const [picked, setPicked] = useState<LessonSourceChoice | null>(null);
  const [page, setPage] = useState(beside.source?.page ?? null);
  const [retries, setRetries] = useState(0);
  const title = t("Where does this screen come from?");

  function choose(source: LessonSourceChoice, from: number | null) {
    onChange((view) => ({
      beside: { ...view.beside, source: { id: source.id, page: from } },
      sourceTitle: source.title,
    }));

    onClose();
  }

  /** A file is asked for its page too. */
  function pick(source: LessonSourceChoice) {
    if (!source.hasPages) {
      choose(source, null);
      return;
    }

    setPage(source.id === beside.source?.id ? page : null);
    setPicked(source);
  }

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-5 pt-2">
          {picked ? (
            <>
              <p className="font-medium">{picked.title}</p>
              <PageField onChange={setPage} page={page} />
            </>
          ) : (
            <>
              <Input
                aria-label={t("Search your sources")}
                onChange={(event) => setWords(event.target.value)}
                placeholder={t("Search…")}
                type="search"
                value={words}
              />
              <SourceList
                key={retries}
                lessonId={lessonId}
                onPick={pick}
                onRetry={() => setRetries((count) => count + 1)}
                pickedId={beside.source?.id}
                words={words.trim()}
              />
            </>
          )}
        </DrawerContent>
        {(picked ?? beside.source) && (
          <DrawerFooter>
            {picked ? (
              <EnterButton onClick={() => choose(picked, page)} size="lg">
                {t({ description: "Shows the picked source under the screen.", message: "Use it" })}
              </EnterButton>
            ) : (
              <Button
                onClick={() => {
                  onChange((view) => ({
                    beside: { ...view.beside, source: null },
                    sourceTitle: null,
                  }));

                  onClose();
                }}
                size="lg"
                variant="outline"
              >
                {t("Take off “{title}”", { title: sourceTitle ?? "" })}
              </Button>
            )}
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}

/** What a screen says it comes from, and the way to change it. */
export function ScreenSource({
  canEdit,
  onOpen,
  view: { beside, sourceTitle },
}: {
  canEdit: boolean;
  onOpen: () => void;
  view: ScreenView;
}) {
  const t = useExtracted();

  if (!beside.source) {
    return null;
  }

  const name = beside.source.page
    ? t("{title}, page {page}", { page: String(beside.source.page), title: sourceTitle ?? "" })
    : sourceTitle;

  const words = (
    <>
      <BookOpenCheckIcon aria-hidden="true" data-icon="inline-start" />
      <span className="truncate">{name}</span>
    </>
  );

  return canEdit ? (
    <Button
      aria-label={t("Change where it comes from: {name}", { name: name ?? "" })}
      className="text-muted-foreground max-w-full self-start"
      onClick={onOpen}
      size="sm"
      variant="outline"
    >
      {words}
    </Button>
  ) : (
    <p className="text-muted-foreground flex items-center gap-1.5 text-sm [&_svg]:size-3.5">
      {words}
    </p>
  );
}
