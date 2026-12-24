"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { LockOpenIcon, TimerIcon } from "lucide-react";
import { type ReactNode } from "react";
import { useLearnRoutes } from "../learn-context";
import { useSubscribingLifts } from "./comes-back-words";
import { CreateAccountLink } from "./create-account-link";
import {
  type HelpLimit,
  type LimitNoticeProps,
  type LimitWords,
  type NoticeLimit,
} from "./help-limit-notice";
import { LimitRow } from "./limit-row";
import { useComesBackDay } from "./limit-row-words";
import {
  LogInLink,
  SaidLine,
  SignUpMainLink,
  SubscribeAction,
  SubscribeMainLink,
} from "./subscribe-gate";

export function needsAccount(limit: NoticeLimit): boolean {
  return (
    limit.status === "signUpRequired" || (limit.status === "limitReached" && limit.tier === "guest")
  );
}

export function useHasWayOn(): (limit: NoticeLimit) => boolean {
  const subscribingLifts = useSubscribingLifts();
  return (limit) => needsAccount(limit) || subscribingLifts(limit);
}

/** `LimitMainAction` for a row that holds other actions too. */
export function LimitMainLink({ limit }: { limit: NoticeLimit }) {
  const subscribingLifts = useSubscribingLifts();

  if (needsAccount(limit)) {
    return <SignUpMainLink />;
  }

  return subscribingLifts(limit) ? <SubscribeMainLink /> : null;
}

/** `LimitMainLink`'s other action, which only a guest has. */
export function LimitLogInLink({ limit }: { limit: NoticeLimit }) {
  const routes = useLearnRoutes();
  return needsAccount(limit) ? <LogInLink href={routes.signUp} /> : null;
}

function useWayOn({
  actionSize,
  limit,
  linkComponent,
  routes,
}: Omit<LimitNoticeProps, "className"> & { limit: NoticeLimit }): ReactNode {
  const subscribingLifts = useSubscribingLifts();

  if (needsAccount(limit)) {
    return <CreateAccountLink href={routes.signUp} size={actionSize} />;
  }

  return routes.upgrade && subscribingLifts(limit) ? (
    <SubscribeAction href={routes.upgrade} link={linkComponent} size={actionSize} />
  ) : null;
}

/**
 * A limit as its row (`LimitRow`): what's limited, the allowance as cells where the screen knows
 * it, the day more comes back and the way on. A screen reader hears the same as a sentence. A short
 * break or a missing account has nothing to draw, so its words are the row's.
 */
export function LimitNoticeBody({
  action,
  actionSize,
  allowance,
  className,
  limit,
  linkComponent,
  mark,
  routes,
  words,
}: LimitNoticeProps & { action?: ReactNode; limit: HelpLimit; words: LimitWords }) {
  const comesBack = useComesBackDay(limit);
  const offeredWay = useWayOn({ actionSize, limit, linkComponent, routes });
  const wayOn = words.opened ? null : offeredWay;
  const drawn = Boolean(words.label && comesBack && !words.opened);

  return (
    <LimitRow
      action={
        (wayOn || action) && (
          <span className="flex flex-wrap items-center gap-2">
            {wayOn}
            {action}
          </span>
        )
      }
      allowance={drawn ? allowance : null}
      className={className}
      mark={getMark({ limit, opened: words.opened }) ?? mark}
      said={<Words muted={!drawn} words={words} />}
      when={drawn && !words.provisional ? comesBack : undefined}
    >
      {drawn ? words.label : null}
    </LimitRow>
  );
}

function getMark({ limit, opened }: { limit: HelpLimit; opened?: boolean }): ReactNode {
  if (limit.status === "slowDown") {
    return <TimerIcon aria-hidden="true" />;
  }

  return opened ? <LockOpenIcon aria-hidden="true" /> : undefined;
}

/**
 * What stopped and its one line. Each keeps its place, so the line is the same element when its
 * words change (a day that came), and a screen reader isn't read a new one.
 */
function Words({ muted, words }: { muted: boolean; words: LimitWords }) {
  return (
    <>
      {words.title && <span>{words.title}</span>}
      {words.title && words.line && " "}
      {words.line && (
        <span
          className={cn(
            muted && words.title && "text-muted-foreground block font-normal",
            words.provisional && "invisible",
          )}
        >
          <SaidLine line={words.line} said={words.said} />
        </span>
      )}
    </>
  );
}
