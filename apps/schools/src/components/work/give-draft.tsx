"use client";

import { type GiveTo, getGivePath } from "@/lib/school-paths";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { createContext, use, useState } from "react";
import { type Audience, useAudienceWords } from "./use-audience";

const Draft = createContext<{ edited?: boolean; to: GiveTo; save?: (to: GiveTo) => void }>({
  to: {},
});

export function GiveDraft({
  children,
  dueOn,
  forIds,
}: React.PropsWithChildren<{
  dueOn?: string | null;
  /** Whom the teacher picked. Left out, each thing on the page says whom it's for until they pick. */
  forIds?: readonly string[];
}>) {
  const [edited, setEdited] = useState<GiveTo | null>(null);
  const to = edited ?? { dueOn, personIds: forIds };

  return <Draft value={{ edited: edited !== null, save: setEdited, to }}>{children}</Draft>;
}

export function useGiveTo(personIds: readonly string[]) {
  const { to } = use(Draft);
  return { dueOn: to.dueOn, personIds: to.personIds ?? personIds };
}

function toThese({
  personIds,
  students,
}: { personIds: readonly string[] } & Pick<ToGive, "students">): Audience {
  if (personIds.length === 0) {
    return null;
  }

  const ids = students
    .filter(({ personId }) => personIds.includes(personId))
    .map(({ enrollmentId }) => enrollmentId);

  return ids.length === personIds.length ? ids : [];
}

export function useGiveDraft({
  forIds,
  given,
  work,
}: {
  forIds: readonly string[];
  given: ToGive;
  work: Parameters<typeof getGivePath>[0];
}) {
  const { students } = given;
  const { nameGiving } = useAudienceWords(given);
  const { edited, save } = use(Draft);
  const requested = useGiveTo(forIds);
  const { personIds } = requested;
  const dueOn = requested.dueOn === undefined ? (given.dueDays[0] ?? null) : requested.dueOn;
  const audience = toThese({ personIds, students });
  const these = toThese({ personIds: forIds, students });
  const to = { dueOn, personIds };

  function update(next: GiveTo) {
    const href = getGivePath({ ...work, ...to, ...next });
    save?.({ ...to, ...next });
    globalThis.history.replaceState(null, "", href.slice(href.indexOf("?")));
  }

  function setAudience(ids: Audience) {
    const picked = students
      .filter(({ enrollmentId }) => ids?.includes(enrollmentId))
      .map(({ personId }) => personId);

    if (ids === null || (picked.length > 0 && picked.length === ids.length)) {
      update({ personIds: picked });
    }
  }

  return {
    audience,
    dueOn,
    edited,
    giving: audience?.length === 0 ? null : nameGiving(audience),
    hasDestination: requested.dueOn !== undefined || personIds.length > 0,
    setAudience,
    setDueOn: (day: string | null) => update({ dueOn: day }),
    these: these?.length ? these : null,
    to,
  };
}
