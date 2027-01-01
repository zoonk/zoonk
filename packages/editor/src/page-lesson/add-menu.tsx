"use client";

import { type DraftScreen } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import {
  ChartColumnBigIcon,
  CircleHelpIcon,
  CodeXmlIcon,
  ColumnsIcon,
  ImageIcon,
  ImagesIcon,
  ListTreeIcon,
  type LucideIcon,
  PlusIcon,
  SquareTerminalIcon,
  Table2Icon,
  TypeIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { type AddedKind, listAddable } from "./new-screen";
import { fileInputProps, useTakeFiles } from "./pick-picture";

export function AddMenu({
  onAdd,
  onFiles,
  screens,
}: {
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
    code: {
      icon: CodeXmlIcon,
      name: t({ description: "Adds a screen of program code to a lesson.", message: "Code" }),
    },
    compare: {
      icon: ColumnsIcon,
      name: t({
        description: "Adds a screen that compares ways of doing something.",
        message: "Ways compared",
      }),
    },
    sort: {
      icon: ListTreeIcon,
      name: t({
        description: "Adds a screen to a lesson where people put cases into groups.",
        message: "Cases to sort",
      }),
    },
    table: {
      icon: Table2Icon,
      name: t({
        description: "Adds a table to a lesson, for something people look up or compare.",
        message: "Table",
      }),
    },
    terminal: {
      icon: SquareTerminalIcon,
      name: t({
        description:
          "Adds a screen to a lesson with what someone types in a command line and what it prints.",
        message: "Terminal",
      }),
    },
    try: {
      icon: CircleHelpIcon,
      name: t({
        description:
          "Adds a question to a lesson, which people guess before the next screen shows the answer.",
        message: "A guess",
      }),
    },
    which: {
      icon: ImagesIcon,
      name: t({
        description: "Adds a question whose answers are two pictures, one of them right.",
        message: "Which is right?",
      }),
    },
    words: {
      icon: TypeIcon,
      name: t({
        description: "Adds a screen to a lesson that says one step in words, with no picture.",
        message: "Only words",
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
          {listAddable(screens).map((type) => {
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
