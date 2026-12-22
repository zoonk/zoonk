"use client";

import { markCertificateShownAction } from "@zoonk/learner-web/components/learn/certificate-actions";
import { stayingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect } from "react";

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
