"use client";

import { useChange } from "@/components/use-change";
import { makePathAction } from "@/lib/actions/path-actions";
import { getPathPath } from "@/lib/month-paths";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { usePathRefusals } from "./row-words";

type From = Parameters<typeof makePathAction>[1];

/** Their ids are core's. */
function useStarts(): { from: From; id: string; name: string; picture: StickerName }[] {
  const t = useExtracted();

  return [
    {
      from: { from: { kind: "ready", readyId: "shop" } },
      id: "shop",
      name: t({ description: "Where somebody works.", message: "At a shop" }),
      picture: "market stall",
    },
    {
      from: { from: { kind: "ready", readyId: "call-center" } },
      id: "call-center",
      name: t({
        description: "What somebody does at work, by phone or chat.",
        message: "Answering customers",
      }),
      picture: "headphones",
    },
    {
      from: { from: { kind: "ready", readyId: "office" } },
      id: "office",
      name: t({ description: "Where somebody works.", message: "At an office" }),
      picture: "laptop",
    },
    {
      from: { from: { kind: "ready", readyId: "warehouse" } },
      id: "warehouse",
      name: t({ description: "Where somebody works.", message: "At a warehouse" }),
      picture: "forklift",
    },
    {
      from: { from: { kind: "ready", readyId: "clinic" } },
      id: "clinic",
      name: t({ description: "Where somebody works.", message: "At a clinic" }),
      picture: "stethoscope",
    },
    {
      from: {
        from: {
          kind: "rows",
          things: [],
          title: t({
            description: "The name a company's own first month starts with, for each new person.",
            message: "A new person’s first month",
          }),
        },
      },
      id: "empty",
      name: t({
        description: "Row that starts a first month with nothing in it.",
        message: "An empty month",
      }),
      picture: "calendar",
    },
  ];
}

/** Where a new person will work, which gives their first month what it starts with. */
export function NewMonth({ company, onClose }: { company: string; onClose: () => void }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = usePathRefusals();
  const starts = useStarts();
  const { change, pending } = useChange();
  const [pressed, setPressed] = useState<string | null>(null);

  return (
    <Drawer onOpenChange={(open) => !open && !pending && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description:
                "Title of a sheet that starts a new person's first month from where they'll work.",
              message: "Where do they start?",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <ListGroup>
            {starts.map(({ from, id, name, picture }) => (
              <PictureRow
                key={id}
                open={{
                  onClick: () => {
                    if (pending) {
                      return;
                    }

                    setPressed(id);

                    change(() => makePathAction(company, from), {
                      onReady: ({ pathId }) => {
                        router.push(getPathPath(company, pathId));
                        onClose();
                      },
                      refusals,
                    });
                  },
                }}
                picture={getSticker(picture)}
                title={name}
              >
                {pending && pressed === id && <Spinner aria-label={t("Getting ready…")} />}
              </PictureRow>
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
