"use client";

import { type LessonEmbed } from "@zoonk/core/brands/lessons/embed/find-lesson-embed";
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
import { CopyCode } from "./copy-code";
import { CopyLink } from "./copy-link";

export function LessonLinkDrawer({
  address,
  embed,
  onClose,
  path,
}: {
  address: string;
  embed: LessonEmbed | null;
  onClose: () => void;
  path: string;
}) {
  const t = useExtracted();
  const url = `https://${address}${path}`;

  return (
    <Drawer onOpenChange={(isOpen) => !isOpen && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("It’s on your page")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col items-center gap-5 pt-2">
          <QrCode className="size-44 rounded-xl" label={t("Scan to open the lesson")} url={url} />
          <p className="font-mono text-sm wrap-anywhere">{`${address}${path}`}</p>
        </DrawerContent>
        <DrawerFooter>
          <a
            className={buttonVariants({ size: "lg", variant: embed ? "ghost" : "outline" })}
            href={path}
            rel="noreferrer"
            target="_blank"
          >
            {t({
              description: "[as-visitors] Opens the lesson as visitors see it.",
              id: "seeAsVisitors",
              message: "See it",
            })}
          </a>
          {embed && <CopyCode code={embed.html} />}
          <CopyLink url={url} />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

export function PublishedDrawer(
  place: Pick<React.ComponentProps<typeof LessonLinkDrawer>, "address" | "embed" | "path">,
) {
  const router = useRouter();
  const pathname = usePathname();

  return <LessonLinkDrawer {...place} onClose={() => router.replace(pathname)} />;
}
