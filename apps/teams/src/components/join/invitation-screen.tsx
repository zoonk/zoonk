"use client";

import { acceptInvitationAction } from "@/lib/actions/start-actions";
import { getPathNext, getWaitingPath } from "@/lib/company-paths";
import { type Invitation } from "@zoonk/core/teams/joining/invitation";
import { type DrawnFace } from "@zoonk/core/teams/people/person-look-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { DoorPage } from "./door-page";
import { PickYourFace } from "./pick-your-face";

type Ready = Extract<Invitation, { status: "ready" }>;

/** A practice is a conversation, whoever it's with. */
function toPicture({ kind, picture }: Pick<Ready["waits"][number], "kind" | "picture">) {
  return picture ?? (kind === "situation" ? getSticker("speech bubble") : null);
}

export function InvitationScreen({
  company,
  loginHref,
  name,
  next,
  startsOn,
  token,
  waits,
  who,
}: Pick<Ready, "startsOn" | "waits" | "who"> & {
  company: { color: string | null; logo: string | null; name: string };
  /** For an email that has an account already, which comes back here signed in. */
  loginHref: string;
  name: string;
  /** The page the email was about. */
  next?: string;
  token: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const failed = useChangeSaveFailed();
  const [pending, startTransition] = useTransition();
  const [face, setFace] = useState<DrawnFace | null>(null);

  const open = () =>
    startTransition(async () => {
      const { data: used } = await safeAsync(() => acceptInvitationAction(token, locale, face));

      if (used?.status === "in") {
        router.replace(getPathNext(used.address, next));
      } else if (used?.status === "waits") {
        router.replace(getWaitingPath(used.companyId));
      } else if (used?.status === "signIn") {
        globalThis.location.assign(loginHref);
      } else if (used?.status === "ended") {
        showErrorToast(t("This link ended. Ask for a new one."));
      } else {
        failed();
      }
    });

  const [first, ...rest] = waits;

  const by =
    who?.by &&
    (who.team
      ? t({
          description:
            "On an invitation to a company's training. {name} is a colleague and {team} a team there, such as Support.",
          message: "{name} invited you to {team}",
          values: { name: who.by, team: who.team },
        })
      : t({
          description: "On an invitation to a company's training. {name} is a colleague.",
          message: "{name} invited you",
          values: { name: who.by },
        }));

  const opensOn =
    startsOn &&
    t({
      description:
        "On an invitation, over the courses that wait for somebody new. {day} is their first day at the company, such as Monday, January 4.",
      message: "It all opens on {day}.",
      values: { day: formatDate(toIsoDay(startsOn), "sentence", { weekday: true }) },
    });

  const starts =
    first &&
    t({
      description:
        "On an invitation, under “Welcome, Ivy”: the course that opens when they press Start. {title} is its name.",
      message: "You start with “{title}”",
      values: { title: first.title },
    });

  return (
    <DoorPage
      below={<PickYourFace onPick={setFace} person={{ id: token, name }} picked={face} />}
      company={company}
      inside={
        rest.length > 0 &&
        rest.map(({ id, kind, picture, title }) => (
          <PictureCard
            ground={kind === "situation" ? "conversation" : { company: company.color }}
            key={id}
            picture={toPicture({ kind, picture })}
            title={title}
          />
        ))
      }
      line={opensOn || starts || by}
      picture={first && toPicture(first)}
      title={t({
        description: "{name} is the first name of somebody new at a company.",
        message: "Welcome, {name}",
        values: { name: getFirstName(name) },
      })}
    >
      <EnterButton busy={pending} onClick={open} size="lg">
        {startsOn
          ? t({
              description:
                "A button. On an invitation before somebody's first day at a company: says yes to it. Nothing opens until that day.",
              message: "Join",
            })
          : t({
              description:
                "[start-button] A button. On an invitation: opens the company's page and signs them in.",
              message: "Start",
            })}
      </EnterButton>
    </DoorPage>
  );
}
