"use client";

import { type CompanyFont, drawFont } from "@zoonk/core/brands/look/draw-look";
import { type LookFace } from "@zoonk/core/brands/look/look-contract";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { FileButton } from "@zoonk/ui/components/file-button";
import { getFaceSheet, getFaceStack } from "@zoonk/ui/lib/company-look";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useRef, useState } from "react";
import { type FontProblem, useAddFont } from "./use-add-font";

const FONT_FILES = ".woff2,.woff,.ttf,.otf,font/*";

/** The faces every device has. */
function useDeviceFaces(): { kind: LookFace["kind"]; name: string }[] {
  const t = useExtracted();

  return [
    {
      kind: "sans",
      name: t({ description: "[typeface] Simple letters, like most screens.", message: "Plain" }),
    },
    {
      kind: "serif",
      name: t({ description: "[typeface] Letters like a printed book's.", message: "Bookish" }),
    },
    {
      kind: "mono",
      name: t({
        description: "[typeface] Letters that are all as wide, like a typewriter's.",
        message: "Typewriter",
      }),
    },
  ];
}

type Named = { font: CompanyFont | null; kind: LookFace["kind"]; name: string };

const toDrawn = ({ font, kind }: Named) => ({ font: font && drawFont(font, "team"), kind });

function FaceName({ named }: { named: Named }) {
  return (
    <span
      className="min-w-0 truncate text-base leading-6"
      style={{ fontFamily: getFaceStack(toDrawn(named)) }}
    >
      {named.name}
    </span>
  );
}

function FaceRow({
  disabled,
  isCurrent,
  named,
  onPick,
}: {
  disabled: boolean;
  isCurrent: boolean;
  named: Named;
  onPick: () => void;
}) {
  return (
    <ListRowButton
      aria-current={isCurrent || undefined}
      chevron={false}
      disabled={disabled}
      onClick={onPick}
    >
      <ListRowContent>
        <FaceName named={named} />
      </ListRowContent>
      {isCurrent && (
        <ListRowTrailing>
          <CheckIcon aria-hidden="true" className="text-foreground size-4" />
        </ListRowTrailing>
      )}
    </ListRowButton>
  );
}

/** Each file we can't use, and why. */
function FontProblems({ problems }: { problems: readonly FontProblem[] }) {
  return (
    <ListGroup className="empty:hidden" role="alert">
      {problems.map(({ file, words }) => (
        <ListRow key={file}>
          <ListRowContent>
            {file && <ListRowTitle className="wrap-anywhere">{file}</ListRowTitle>}
            <ListRowDescription className="text-destructive-text">{words}</ListRowDescription>
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** One of the page's two typefaces: its name written in itself, over every other it could be. */
export function FaceField<Face extends LookFace>({
  face,
  fonts,
  label,
  onAdded,
  onChange,
}: {
  face: Face;
  fonts: readonly CompanyFont[];
  label: string;
  /** One someone just sent, before it's picked. */
  onAdded: (font: CompanyFont) => void;
  onChange: (picked: Pick<LookFace, "fontId" | "kind">, font: CompanyFont | null) => void;
}) {
  const t = useExtracted();
  const id = useId();
  const [open, setOpen] = useState(false);
  const devices = useDeviceFaces();

  const choices: Named[] = [
    // Until its files are here a device shows the kind the page has now.
    ...fonts.map((font) => ({ font, kind: face.kind, name: font.name })),
    ...devices.map((device) => ({ ...device, font: null })),
  ];

  const isCurrent = ({ font, kind }: Named) =>
    font ? font.id === face.fontId : face.fontId === null && kind === face.kind;

  const current = choices.find((choice) => isCurrent(choice));

  function pick({ font, kind }: Named) {
    onChange({ fontId: font?.id ?? null, kind }, font);
    setOpen(false);
  }

  const visit = useRef(0);
  const { add, adding, forget, problems } = useAddFont();

  /** Someone who closed the list meanwhile moved on, so it only joins the others there. */
  function addFiles(files: readonly File[]) {
    const opened = visit.current;

    add(files, (font) => {
      onAdded(font);

      if (opened === visit.current) {
        pick({ font, kind: face.kind, name: font.name });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <style>{getFaceSheet(choices.map((choice) => toDrawn(choice)))}</style>
      <span className="text-sm leading-none font-medium" id={id}>
        {label}
      </span>
      <Drawer
        onOpenChange={(isOpen) => {
          visit.current += 1;
          setOpen(isOpen);
          forget();
        }}
        open={open}
      >
        <DrawerTrigger
          render={
            <Button
              aria-labelledby={`${id} ${id}-name`}
              className="w-full justify-between text-start"
              icon={<ChevronsUpDownIcon aria-hidden="true" />}
              iconPosition="end"
              size="lg"
              variant="outline"
            />
          }
        >
          <span className="flex min-w-0" id={`${id}-name`}>
            {current && <FaceName named={current} />}
          </span>
        </DrawerTrigger>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{label}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-5">
            <ListGroup aria-busy={adding}>
              {choices.map((choice) => (
                <FaceRow
                  disabled={adding}
                  isCurrent={isCurrent(choice)}
                  key={choice.font?.id ?? choice.kind}
                  named={choice}
                  onPick={() => pick(choice)}
                />
              ))}
            </ListGroup>
            <FontProblems problems={problems} />
            <FileButton
              accept={FONT_FILES}
              className="w-full"
              busy={adding}
              multiple
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";

                if (files.length > 0) {
                  addFiles(files);
                }
              }}
              size="lg"
            >
              {t({
                description:
                  "[typeface] Sends the files of a typeface the company has, for its page.",
                id: "addTypeface",
                message: "Add your own",
              })}
            </FileButton>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </div>
  );
}
