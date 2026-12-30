"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { usePathname, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { useExtracted } from "next-intl";
import { CopyLink } from "./copy-link";

/** Where a new lesson is, to hand to someone at once: its address to paste and its code to scan. */
export function PublishedDrawer({ address, slug }: { address: string; slug: string }) {
  const t = useExtracted();
  const router = useRouter();
  const pathname = usePathname();
  const url = `https://${address}/lessons/${slug}`;

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && router.replace(pathname)} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("It’s on your page")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col items-center gap-5 pt-2">
          <QrCode className="size-44 rounded-xl" label={t("Scan to open the lesson")} url={url} />
          <p className="font-mono text-sm break-all">{`${address}/lessons/${slug}`}</p>
        </DrawerContent>
        <DrawerFooter>
          <a
            className={buttonVariants({ size: "lg", variant: "outline" })}
            href={`/lessons/${slug}`}
            rel="noreferrer"
            target="_blank"
          >
            {t({ description: "Opens the lesson as visitors see it.", message: "See it" })}
          </a>
          <CopyLink url={url} />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
