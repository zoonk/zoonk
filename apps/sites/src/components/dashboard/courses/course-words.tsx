"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import { PAGE_LIMITS } from "@zoonk/core/brands/pages/page-limits";
import { TheirChange } from "@zoonk/editor/changes/their-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useDraft } from "../use-draft";
import { usePublish } from "../use-publish";
import { MAX_PART_TITLE } from "./part-drawer";

const FORM_ID = "course-words";

type Words = { line: string; title: string };

function clean({ line, title }: Words): Words {
  return { line: line.trim(), title: title.trim() };
}

/** Words written where they're read: a field only once someone goes to change them. */
function InPlaceField({
  className,
  language,
  onChange,
  ...field
}: Pick<
  React.ComponentProps<typeof Textarea>,
  "aria-label" | "className" | "maxLength" | "readOnly" | "value"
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

/** What customers read about a course on the company's page, and its picture there. */
export function useCourseWords({
  course: { id, onPage, title },
}: {
  course: Pick<BrandCourseDetail, "id" | "title"> & {
    onPage: NonNullable<BrandCourseDetail["onPage"]>;
  };
}) {
  const t = useExtracted();
  const { publish, publishing } = usePublish();
  const saved: Words = { line: onPage.line, title };
  const { edit, isTheirs, keep, set, takeTheirs, was, words } = useDraft<Words>({ clean, saved });
  const isChanged = Object.keys(set).length > 0;
  const isComplete = words.line.trim() !== "" && words.title.trim() !== "";

  function send() {
    if (isChanged && isComplete && !publishing) {
      publish({
        message: t("Updated"),
        onPublished: keep,
        save: () => publishEditAction({ id, model: "AcademyCourse", set, was }),
      });
    }
  }

  return { edit, isChanged, isComplete, isTheirs, publishing, saved, send, takeTheirs, words };
}

type CourseWords = ReturnType<typeof useCourseWords>;

export function CourseWordsForm({
  color,
  imageUrl,
  language,
  words: { edit, isTheirs, publishing, saved, send, takeTheirs, words },
}: {
  color: string | null;
  imageUrl: string | null;
  language: string;
  words: CourseWords;
}) {
  const t = useExtracted();

  return (
    <form
      className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7"
      id={FORM_ID}
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {imageUrl && (
        <CoursePicture
          className="aspect-3/2 w-full sm:w-64"
          color={color}
          imageUrl={imageUrl}
          isMain
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1>
          <InPlaceField
            aria-label={t("Title")}
            className="text-title"
            language={language}
            maxLength={MAX_PART_TITLE}
            onChange={(title) => edit({ title })}
            readOnly={publishing}
            value={words.title}
          />
        </h1>
        {isTheirs("title") && (
          <TheirChange onTake={() => takeTheirs("title")} words={saved.title} />
        )}
        <InPlaceField
          aria-label={t({
            description: "The line under a course's title on a company's page.",
            message: "The line under its title",
          })}
          className="text-muted-foreground focus:text-foreground text-base"
          language={language}
          maxLength={PAGE_LIMITS.line}
          onChange={(line) => edit({ line })}
          readOnly={publishing}
          value={words.line}
        />
        {isTheirs("line") && <TheirChange onTake={() => takeTheirs("line")} words={saved.line} />}
      </div>
    </form>
  );
}

/** There once something is changed, so a page someone only reads asks for nothing. */
export function CourseWordsBar({
  words: { isChanged, isComplete, publishing },
}: {
  words: CourseWords;
}) {
  const t = useExtracted();

  return (
    isChanged && (
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={publishing}
            className="w-full lg:w-auto"
            disabled={!isComplete}
            form={FORM_ID}
            size="lg"
            type="submit"
          >
            {t({ description: "Puts an edit live on a company's page.", message: "Publish" })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    )
  );
}
