"use client";

import { readLookAgainAction } from "@/lib/dashboard/page-actions";
import { type CompanyFont } from "@zoonk/core/brands/look/draw-look";
import { type CompanyLook } from "@zoonk/core/brands/look/look-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";

/**
 * Reads the company's website again into the form. An answer that comes after someone changed the
 * look, or asked again, is let go: what they chose since is newer.
 */
export function useReadLook({
  look,
  onRead,
  website,
}: {
  look: CompanyLook | null;
  onRead: (read: { fonts: CompanyFont[]; look: CompanyLook }) => void;
  website: string | null;
}) {
  const t = useExtracted();
  const asked = useRef(0);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  function letGo() {
    asked.current += 1;
    setReading(false);
    setNote(null);
  }

  async function read() {
    letGo();
    const ask = asked.current;
    setReading(true);
    const { data } = await safeAsync(() => readLookAgainAction());

    if (ask !== asked.current) {
      return;
    }

    setReading(false);

    if (data?.status === "read") {
      const isSame = JSON.stringify(data.look) === JSON.stringify(look);
      setNote(isSame ? t("{website} still looks like this.", { website: website ?? "" }) : null);
      onRead(data);
      return;
    }

    if (data?.status === "unreadable") {
      setNote(t("We couldn’t read {website}, so nothing changed.", { website: website ?? "" }));
      return;
    }

    setNote(
      data?.status === "limited"
        ? t("That’s all for today. Try again tomorrow.")
        : t("That didn’t work. Try again."),
    );
  }

  return { letGo, note, read, reading };
}
