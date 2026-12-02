"use client";

import { saveBuddyAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { useBrowserOrigin } from "@/lib/http/use-browser-origin";
import {
  type CertificateFacts,
  type OwnedCertificateFacts,
} from "@zoonk/core/certificates/certificate-contract";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { MilestoneCeremony } from "@zoonk/learn/ceremonies/milestone-ceremony";
import { CertificateMoment } from "@zoonk/learn/certificates/certificate-moment";
import { type EarnedMoments } from "@zoonk/learn/session/moment-ceremony";
import { getCertificateLinks } from "@zoonk/utils/certificate-links";
import { useState } from "react";
import { markCertificateShownAction, saveCertificateNameAction } from "./certificate-actions";
import { markMilestoneShownAction } from "./milestone-actions";

export function SessionCertificates({
  beforeCeremony = false,
  certificates,
  onClose,
}: {
  beforeCeremony?: boolean;
  certificates: OwnedCertificateFacts[];
  onClose: () => void;
}) {
  const origin = useBrowserOrigin();

  if (!origin) {
    return null;
  }

  return (
    <CertificateMoment
      beforeCeremony={beforeCeremony}
      certificates={certificates}
      getLinks={(facts: CertificateFacts) => getCertificateLinks({ ...facts, origin })}
      onClose={onClose}
      onShown={(code) => void markCertificateShownAction(code)}
      saveName={saveCertificateNameAction}
    />
  );
}

/**
 * What a result earned, full screen and rarest first: its new certificates, then its milestone. The
 * result shows only as the last one closes.
 */
export function SessionCeremony({
  buddy,
  moments,
  onClose,
}: {
  buddy: LearnBuddy | null;
  moments: EarnedMoments;
  onClose: () => void;
}) {
  const [certificatesClosed, setCertificatesClosed] = useState(moments.certificates.length === 0);
  const milestone = moments.ceremony;

  if (!certificatesClosed) {
    return (
      <SessionCertificates
        beforeCeremony={milestone !== null && milestone.kind !== "badge"}
        certificates={moments.certificates}
        onClose={milestone ? () => setCertificatesClosed(true) : onClose}
      />
    );
  }

  if (!milestone) {
    return null;
  }

  return (
    <MilestoneCeremony
      buddy={buddy}
      milestone={milestone}
      onClose={onClose}
      onShown={markMilestoneShownAction}
      onWearGlasses={
        buddy
          ? (glasses) => saveBuddyAction({ glasses, kind: buddy.kind, name: buddy.name })
          : undefined
      }
    />
  );
}
