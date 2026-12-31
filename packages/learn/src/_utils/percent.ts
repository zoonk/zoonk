"use client";

import { useFormatter } from "next-intl";
import { formatProgressShare } from "./progress-share";

/** Takes a share from 0 to 1. */
export function useFormatShare() {
  const format = useFormatter();

  return (share: number, digits = 0) =>
    format.number(share, { maximumFractionDigits: digits, style: "percent" });
}

export function useFormatProgressShare() {
  const formatShare = useFormatShare();
  return (share: number) => formatProgressShare({ formatShare, share });
}
