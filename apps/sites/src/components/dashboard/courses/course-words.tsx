"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type SeenEdit } from "@zoonk/core/brands/changes/publish-edits";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { OWN_PICTURE } from "@zoonk/core/brands/lessons/cover-icons";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { CoverField } from "@zoonk/editor/page-lesson/cover-field";
import { CoverPicker } from "@zoonk/editor/page-lesson/cover-picker";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";

type OnPage = NonNullable<BrandCourseDetail["onPage"]>;

const FORM_ID = "course-words";

const MAX_LINE = 600;

type Words = { line: string | null; needs: string | null; title: string };

const FIELDS = ["line", "needs", "title"] as const;

function clean({ line, needs, title }: Words): Words {
  return { line: line?.trim() || null, needs: needs?.trim() || null, title: title.trim() };
}

function toChange(next: Words, before: Words) {
  const fields = FIELDS.filter((field) => next[field] !== before[field]);
  const pick = (words: Words) => Object.fromEntries(fields.map((field) => [field, words[field]]));
  return fields.length > 0 ? { set: pick(next), was: pick(before) } : null;
}

/** Words written where they're read: a field only once someone goes to change them. */
function InPlaceField({
  className,
  language,
  onChange,
  ...field
}: Pick<
  React.ComponentProps<typeof Textarea>,
  "aria-label" | "className" | "maxLength" | "onBlur" | "placeholder" | "readOnly" | "value"
> & { language: string; onChange: (value: string) => void }) {
  return (
    <span className="group/field relative -mx-3 block">
      <Textarea
        {...field}
        autoComplete="off"
        className={cn(
          "hover:border-input min-h-0 border-transparent py-1.5 pe-11 text-balance",
          className,
        )}
        lang={language}
        onChange={(event) => onChange(event.target.value.replaceAll("\n", " "))}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        rows={1}
      />
      <PencilIcon
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute inset-e-3 top-2.5 size-4 group-focus-within/field:hidden"
      />
    </span>
  );
}

/**
 * A course being made saves its words as someone leaves them, each save over what the one before it
 * stores, answered yet or not. A live one waits for a press.
 */
export function useCourseWords({
  course: {
    id,
    line,
    needs,
    onPage: { isLive },
    title,
  },
}: {
  course: Pick<BrandCourseDetail, "id" | "line" | "needs" | "title"> & { onPage: OnPage };
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const saved: Words = { line, needs, title };
  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({ clean, saved });
  const isChanged = Object.keys(set).length > 0;
  const isComplete = words.title.trim() !== "";
  const stored = useRef(saved);

  useEffect(() => {
    if (!publishing) {
      stored.current = { line, needs, title };
    }
  }, [line, needs, publishing, title]);

  function save(change: Pick<SeenEdit, "set" | "was">) {
    publish({
      message: t("Updated"),
      onPublished: keep,
      save: () => publishEditAction({ id, model: "AcademyCourse", ...change }),
    });
  }

  function leave() {
    if (!isComplete) {
      takeTheirs("title");
      return;
    }

    const next = clean(words);
    const change = isLive ? null : toChange(next, stored.current);

    if (change) {
      stored.current = next;
      save(change);
    }
  }

  function send() {
    if (!isLive) {
      leave();
    } else if (isChanged && isComplete && !publishing) {
      save({ set, was });
    }
  }

  return {
    edit,
    isComplete,
    isTheirs,
    leave,
    needsPress: isLive && isChanged,
    publishing,
    saved,
    send,
    takeTheirs,
    words,
  };
}

type CourseWords = ReturnType<typeof useCourseWords>;

/** The icon beside a course on the company's page, which every language of it shows. */
function CourseCover({ onPage: { cover, placeId } }: { onPage: OnPage }) {
  const t = useExtracted();
  const { publish } = usePublish();
  const [isPicking, setIsPicking] = useState(false);

  return (
    <>
      <CoverField cover={cover} disabled={false} onOpen={() => setIsPicking(true)} picture={null} />
      {isPicking && (
        <CoverPicker
          current={cover}
          onClose={() => setIsPicking(false)}
          onPick={(picked) =>
            publish({
              message: t("Updated"),
              save: () =>
                publishEditAction({
                  id: placeId,
                  model: "AcademyCourse",
                  set: { cover: picked },
                  was: { cover: cover ?? OWN_PICTURE },
                }),
            })
          }
          photo={null}
        />
      )}
    </>
  );
}

export function CourseWordsForm({
  canEdit,
  language,
  onPage,
  words: { edit, isTheirs, leave, publishing, saved, send, takeTheirs, words },
}: {
  canEdit: boolean;
  language: string;
  onPage: OnPage;
  words: CourseWords;
}) {
  const t = useExtracted();
  const isFixed = !canEdit || (onPage.isLive && publishing);

  return (
    <form
      className="flex items-start gap-4"
      id={FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {canEdit && !onPage.isTranslation && <CourseCover onPage={onPage} />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1>
          <InPlaceField
            aria-label={t("Title")}
            className="text-title"
            language={language}
            maxLength={PAGE_LESSON_LIMITS.title}
            onBlur={leave}
            onChange={(title) => edit({ title })}
            readOnly={isFixed}
            value={words.title}
          />
        </h1>
        {isTheirs("title") && (
          <TheirChange onTake={() => takeTheirs("title")} words={saved.title} />
        )}
        <InPlaceField
          aria-label={t("What people will be able to do")}
          className="text-base"
          language={language}
          maxLength={MAX_LINE}
          onBlur={leave}
          onChange={(line) => edit({ line })}
          placeholder={t("What people will be able to do")}
          readOnly={isFixed}
          value={words.line ?? ""}
        />
        {isTheirs("line") && (
          <TheirChange onTake={() => takeTheirs("line")} words={saved.line ?? ""} />
        )}
        <InPlaceField
          aria-label={t("What people need first")}
          className="text-muted-foreground text-base"
          language={language}
          maxLength={MAX_LINE}
          onBlur={leave}
          onChange={(needs) => edit({ needs })}
          placeholder={t("What people need first")}
          readOnly={isFixed}
          value={words.needs ?? ""}
        />
        {isTheirs("needs") && (
          <TheirChange onTake={() => takeTheirs("needs")} words={saved.needs ?? ""} />
        )}
      </div>
    </form>
  );
}

export function CourseWordsBar({ words: { isComplete, publishing } }: { words: CourseWords }) {
  const t = useExtracted();

  return (
    <BottomBar>
      <BottomBarActions>
        <EnterButton busy={publishing} disabled={!isComplete} form={FORM_ID} type="submit">
          {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
        </EnterButton>
      </BottomBarActions>
    </BottomBar>
  );
}
