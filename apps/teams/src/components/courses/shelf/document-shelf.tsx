"use client";

import { useCompany } from "@/components/app/company-context";
import { DocumentPage } from "@/components/look/document-page";
import { useChange } from "@/components/use-change";
import { getDocumentPath } from "@/lib/training-paths";
import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import {
  CourseArt,
  CourseChip,
  CourseCover,
  CourseShelf,
} from "@zoonk/learn/_components/course-cover";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useFileDrop } from "@zoonk/ui/hooks/use-file-drop";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { cn } from "@zoonk/ui/lib/utils";
import { LinkIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { sendAddress, sendFile } from "../send-files";
import { useCourseRefusals } from "../use-refusals";
import { type Documents } from "./list-shelf";

const MAX_ADDRESS = 2000;

export type OnDocumentShelf = Documents[number] & {
  /** A new version of it says something a course doesn't. */
  isChanged: boolean;
  picture: LessonIcon | null;
};

function useDocumentLine({ isReading, pages, problem, unreadPages }: Documents[number]) {
  const t = useExtracted();

  if (isReading) {
    return (
      <span className="flex items-center gap-1.5">
        <Spinner aria-hidden="true" />
        {t("Being read")}
      </span>
    );
  }

  if (problem === "pagesUnread" && unreadPages.length > 0) {
    return t({
      description:
        "Under a file with pages nobody can read, such as a blurry scan. {pages} lists their numbers.",
      message: "Can’t read {count, plural, one {page {pages}} other {pages {pages}}}",
      values: { count: unreadPages.length, pages: unreadPages.join(", ") },
    });
  }

  if (problem) {
    return problem === "empty" ? t("There are no words in it to read") : t("Couldn’t be read");
  }

  return pages === null
    ? null
    : t("{count, plural, one {# page} other {# pages}}", { count: pages });
}

/** Its page, with the course made from it on its corner. */
function DocumentCover({ company, document }: { company: string; document: OnDocumentShelf }) {
  const t = useExtracted();
  const color = useCompany()?.current.color;
  const line = useDocumentLine(document);
  const { courses, id, isChanged, picture, problem, title } = document;

  return (
    <CourseCover
      art={
        <>
          <DocumentPage className="aspect-3/4 h-[78%] w-auto" />
          {courses.length > 0 && (
            <CourseArt
              className="absolute inset-e-[8%] bottom-[8%] aspect-square w-1/4 rounded-lg"
              ground={{ company: color }}
              picture={picture}
            />
          )}
        </>
      }
      chip={
        isChanged && (
          <CourseChip>
            {t({
              description:
                "On a course people have, or its document: the document says something new.",
              message: "Changed",
            })}
          </CourseChip>
        )
      }
      open={{ href: getDocumentPath({ company, documentId: id }) }}
      picture={null}
      title={title}
    >
      {line && <span className={cn(problem && "text-warning-text")}>{line}</span>}
    </CourseCover>
  );
}

function AddDocument({ company }: { company: string }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const takeReadable = useReadableFiles();
  const { change, pending, save } = useChange();
  const [isLinking, setIsLinking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = (files: File[]) => {
    for (const file of takeReadable(files)) {
      change(() => sendFile({ company, file }), { refusals });
    }
  };

  const drop = useFileDrop(add);

  return (
    <li className="flex min-w-0 flex-col" {...drop}>
      <input
        accept={SOURCE_UPLOAD_ACCEPT}
        aria-label={t("Choose a file")}
        className="sr-only"
        multiple
        onChange={(event) => add(takeFiles(event.target))}
        ref={input}
        tabIndex={-1}
        type="file"
      />
      <button
        aria-busy={pending}
        className={cn(
          "border-input text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex aspect-3/2 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed text-sm font-medium outline-none focus-visible:ring-[3px]",
          "in-data-dragging:bg-muted",
        )}
        onClick={() => input.current?.click()}
        type="button"
      >
        {pending ? (
          <Spinner aria-hidden="true" />
        ) : (
          <PlusIcon aria-hidden="true" className="size-5" />
        )}
        <span className="lg:hidden">{t("Add a file")}</span>
        <span className="max-lg:hidden">
          {t({
            description:
              "On an empty card among a company's documents, where a file can be dropped.",
            message: "Drop a file",
          })}
        </span>
      </button>
      <button
        className="text-muted-foreground hover:text-foreground mt-3 flex w-fit items-center gap-1.5 text-xs underline-offset-4 hover:underline"
        onClick={() => setIsLinking(true)}
        type="button"
      >
        <LinkIcon aria-hidden="true" className="size-3.5" />
        {t("A page or a folder")}
      </button>
      {isLinking && (
        <EditTextDialog
          label={t("Address")}
          maxLength={MAX_ADDRESS}
          onClose={() => setIsLinking(false)}
          onSave={(url) => save(() => sendAddress({ company, url }), { refusals })}
          placeholder="docs.example.com"
          saveLabel={t("Add")}
          title={t("A page or a folder")}
          value=""
        />
      )}
    </li>
  );
}

export function DocumentShelf({
  canAdd,
  company,
  documents,
}: {
  canAdd: boolean;
  company: string;
  documents: readonly OnDocumentShelf[];
}) {
  const t = useExtracted();

  return (
    <>
      <CourseShelf>
        {documents.map((document) => (
          <DocumentCover company={company} document={document} key={document.id} />
        ))}
        {canAdd && <AddDocument company={company} />}
      </CourseShelf>
      {documents.some(({ isReading }) => isReading) && (
        <RefreshUntilReady again={t("Check again")} />
      )}
    </>
  );
}
