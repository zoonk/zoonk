"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";
import { stayingHere } from "../../lib/session/tap-answer";
import { markCertificateShownAction } from "./certificate-actions";

type ClaimArrival = { codes: string[]; destination: string; stillHere: () => Promise<boolean> };

let arrival: ClaimArrival | null = null;

export function recordCertificateClaimArrival(destination: string, codes: string[]) {
  arrival = { codes, destination, stillHere: stayingHere() };
}

export function CertificateClaimArrival({ destination }: { destination: string }) {
  useEffect(() => {
    if (arrival?.destination !== destination) {
      return;
    }

    const { codes, stillHere } = arrival;
    arrival = null;

    void stillHere().then((stayed) => {
      if (stayed) {
        return Promise.all(codes.map((code) => safeAsync(() => markCertificateShownAction(code))));
      }

      return null;
    });
  }, [destination]);

  return null;
}
