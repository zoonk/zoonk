"use client";

import { type DraftScreen, type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import {
  ChartColumnBigIcon,
  CircleHelpIcon,
  ColumnsIcon,
  ImageIcon,
  ImagesIcon,
  type LucideIcon,
  PlusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { type AddedKind, listAddable } from "./new-screen";
import { fileInputProps, useTakeFiles } from "./pick-picture";

/** What a lesson can have next: more pictures, or one of the few screens that aren't one. */
export function AddMenu({
  kind,
  onAdd,
  onFiles,
  screens,
}: {
  kind: LessonKind;
  onAdd: (kind: AddedKind) => void;
  onFiles: (files: File[]) => void;
  screens: readonly DraftScreen[];
}) {
  const t = useExtracted();
  const input = useRef<HTMLInputElement>(null);
  const take = useTakeFiles(onFiles);

  const kinds: Record<AddedKind, { icon: LucideIcon; name: string }> = {
    bars: {
      icon: ChartColumnBigIcon,
      name: t({ description: "Adds a small bar chart to a lesson.", message: "Bars" }),
    },
    compare: {
      icon: ColumnsIcon,
      name: t({
        description: "Adds a screen that compares ways of doing something.",
        message: "Ways compared",
      }),
    },
    try: {
      icon: CircleHelpIcon,
      name: t({
        description: "Adds a surprising question that opens a lesson.",
        message: "A question to open with",
      }),
    },
    which: {
      icon: ImagesIcon,
      name: t({
        description: "Adds a question whose answers are two pictures, one of them right.",
        message: "Which is right?",
      }),
    },
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t({ description: "Adds a screen to a lesson.", message: "Add" })}
          className="text-muted-foreground hover:bg-muted focus-visible:ring-ring/50 flex h-16 w-13 shrink-0 items-center justify-center rounded-lg border border-dashed outline-none focus-visible:ring-3"
        >
          <PlusIcon aria-hidden="true" className="size-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onClick={() => input.current?.click()}>
            <ImageIcon aria-hidden="true" />
            {t("Pictures or clips")}
          </DropdownMenuItem>
          {listAddable({ kind, screens }).map((type) => {
            const { icon: Icon, name } = kinds[type];

            return (
              <DropdownMenuItem key={type} onClick={() => onAdd(type)}>
                <Icon aria-hidden="true" />
                {name}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <input className="hidden" multiple ref={input} type="file" {...fileInputProps(take)} />
    </>
  );
}
