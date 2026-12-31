"use client";

import { type getAnotherTopicPath } from "@/lib/library-paths";
import { getLibraryPath } from "@/lib/school-paths";
import { useTypedQuery } from "@/lib/use-typed-query";
import { type AppRoute } from "@zoonk/learner-web/i18n/navigation";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { createContext, use, useRef, useState } from "react";
import { ClassCircle } from "../look/class-circle";
import { Door, Doors } from "../look/doors";
import { PlanSheet } from "../plan/plan-sheet";
import { FoundInFile } from "./found-in-file";
import { LibraryField } from "./library-field";
import { type FileClass, useOwnLessons } from "./use-own-lessons";

const PAUSE_MS = 150;

type SearchPath = ReturnType<typeof getAnotherTopicPath> | ReturnType<typeof getLibraryPath>;

/** Has lessons made from the words in the field. Null for whoever may not. */
const MakeFromWords = createContext<(() => void) | null>(null);

export function useMakeFromWords() {
  return use(MakeFromWords);
}

function listFound(area: HTMLElement): HTMLElement[] {
  return [...area.querySelectorAll<HTMLElement>("[data-found] a, [data-found] button")];
}

/**
 * The library's one field and what it found. Down goes into what was found, Enter opens the first one, and the words
 * stay in the address so going back finds them. A file dropped anywhere on it is read for what it teaches.
 */
export function LibrarySearch({
  children,
  classes,
  find,
  getPath = getLibraryPath,
  label,
}: {
  children: React.ReactNode;
  /** Those a lesson can be made for from a file. */
  classes: readonly FileClass[];
  find: string;
  getPath?: (find: string) => AppRoute<SearchPath>;
  label: string;
}) {
  const t = useExtracted();
  const area = useRef<HTMLDivElement>(null);
  const [isOver, setIsOver] = useState(false);
  const { isPending, type, typed } = useTypedQuery({ getPath, pauseMs: PAUSE_MS, query: find });
  const maker = useOwnLessons({ classes, onMade: () => type("") });
  const canMake = classes.length > 0;

  const move = (event: React.KeyboardEvent, by: -1 | 1) => {
    const found = area.current ? listFound(area.current) : [];
    const next = found.findIndex((one) => one.contains(document.activeElement)) + by;

    if (found.length === 0) {
      return;
    }

    event.preventDefault();

    if (next < 0) {
      area.current?.querySelector("input")?.focus();
    } else {
      found[Math.min(next, found.length - 1)]?.focus();
    }
  };

  if (maker.found) {
    return <FoundInFile found={maker.found} maker={maker} />;
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- The arrows only move between the field and what it found, which Tab reaches too, and a file has its own button.
    <div
      className={cn("flex flex-col gap-8 rounded-2xl", isOver && "bg-muted")}
      onDragLeave={() => setIsOver(false)}
      onDragOver={(event) => {
        if (canMake) {
          event.preventDefault();
          setIsOver(true);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsOver(false);
        const [file] = event.dataTransfer.files;

        if (file && canMake && !maker.isReading) {
          maker.bringFile(file);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          move(event, 1);
        } else if (event.key === "ArrowUp") {
          move(event, -1);
        }
      }}
      ref={area}
    >
      <LibraryField
        isPending={isPending || maker.isReading}
        label={label}
        onEnter={() => {
          // What's listed answers the words that are there, never the ones before them.
          if (!isPending && typed.trim() === find && area.current) {
            listFound(area.current)[0]?.click();
          }
        }}
        onFile={canMake ? maker.bringFile : undefined}
        onType={type}
        typed={typed}
      />
      {maker.isReading ? (
        <p className="flex items-center gap-3 text-base" role="status">
          <Spinner aria-hidden="true" />
          {t("Reading it…")}
        </p>
      ) : (
        <div aria-busy={isPending} className="flex flex-col gap-10" data-found="">
          <MakeFromWords value={canMake ? () => maker.bringWords(typed.trim()) : null}>
            {children}
          </MakeFromWords>
        </div>
      )}
      {maker.isAsking && (
        <PlanSheet onClose={maker.startOver} title={t("Which class?")}>
          <Doors>
            {classes.map((one) => (
              <Door
                art={<ClassCircle isNamed name={one.name.split(",", 1)[0] ?? ""} size="100cqw" />}
                key={`${one.classSubjectId}:${one.gradeKey}`}
                open={{ onClick: () => maker.pickClass(one) }}
                title={one.name}
              />
            ))}
          </Doors>
        </PlanSheet>
      )}
    </div>
  );
}
