"use client";

import { useCompany } from "@/components/app/company-context";
import { CourseCover } from "@zoonk/learn/_components/course-cover";
import { type Ground } from "@zoonk/learn/_components/ground";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";

/** Nobody at the company sees what's there. */
export function OwnZoonkCover({ ground }: { ground: Ground }) {
  const t = useExtracted();
  const open = useCompany();

  return (
    open && (
      <CourseCover
        ground={ground}
        open={{ href: open.ownZoonkUrl }}
        picture={getSticker("globe")}
        title={t({
          description:
            "Row that opens somebody's private learning on zoonk.com, apart from their company's.",
          message: "Learn anything you want",
        })}
      />
    )
  );
}
