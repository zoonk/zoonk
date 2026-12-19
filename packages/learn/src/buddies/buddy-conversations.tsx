"use client";

import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { RowPlus } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import {
  PAGE_SECTION_TITLE_CLASS,
  PageSection,
  PageSectionHeader,
  PageSectionTitle,
} from "../_components/page";
import { SheetHeader } from "../_components/sheet-header";
import { useFormatMomentDate, useFormatMomentTime, useMomentDays } from "../_utils/iso-date";

export type BuddyConversation = { id: string; lastAskedAt: string; title: string };

export type BuddyConversationList = {
  conversationHref: (id: string) => string;
  conversations: readonly BuddyConversation[];
  /** Null once every conversation is listed. */
  more: { busy: boolean; failed: boolean; show: () => void } | null;
  newHref: string;
  /** Null while the open conversation has no question yet. */
  openId: string | null;
};

/** Today's rows say when, earlier ones which day. */
function useLastAsked() {
  const formatDate = useFormatMomentDate();
  const formatTime = useFormatMomentTime();
  const { dayOf, today } = useMomentDays();

  return (moment: string): string =>
    dayOf(moment) === today ? formatTime(moment) : formatDate(moment);
}

function ConversationRows({ list, onOpen }: { list: BuddyConversationList; onOpen?: () => void }) {
  const t = useExtracted();
  const lastAsked = useLastAsked();

  return (
    <>
      <ListGroup>
        <ListRowLink
          current={list.openId === null}
          end={<RowPlus />}
          href={list.newHref}
          onClick={onOpen}
        >
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "The first row of the conversations list: starts a conversation with no questions yet.",
                message: "New conversation",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLink>

        {list.conversations.map((conversation) => (
          <ListRowLink
            current={conversation.id === list.openId}
            href={list.conversationHref(conversation.id)}
            key={conversation.id}
            onClick={onOpen}
          >
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle className="truncate text-nowrap">{conversation.title}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{lastAsked(conversation.lastAskedAt)}</ListRowTrailing>
            </ListRowBody>
          </ListRowLink>
        ))}
      </ListGroup>

      {list.more && (
        <div className="flex flex-col items-start gap-2">
          {list.more.failed && (
            <p className="text-muted-foreground text-sm" role="alert">
              {t("Couldn’t load more conversations. Try again.")}
            </p>
          )}
          <Button busy={list.more.busy} onClick={list.more.show} size="sm" variant="outline">
            {t({
              description: "A button under a list that loads more of its rows.",
              message: "Show more",
            })}
          </Button>
        </div>
      )}
    </>
  );
}

/** `onOpen` runs as a row is pressed, before its conversation shows. */
export function BuddyConversations({
  list,
  onOpen,
}: {
  list: BuddyConversationList;
  onOpen?: () => void;
}) {
  const t = useExtracted();
  const titleId = useId();

  return (
    <PageSection aria-labelledby={titleId} data-slot="buddy-conversations">
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>
          {t({
            description:
              "The list of the learner's separate conversations with their buddy, and the button that opens it.",
            message: "Conversations",
          })}
        </PageSectionTitle>
      </PageSectionHeader>
      <ConversationRows list={list} onOpen={onOpen} />
    </PageSection>
  );
}

/** The same list under 72rem, opened from the buddy's name menu. */
export function BuddyConversationsDrawer({
  list,
  onOpenChange,
  open,
}: {
  list: BuddyConversationList;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Conversations")}</DrawerTitle>
        </SheetHeader>

        <DrawerContent className="flex flex-col gap-3 pt-2">
          <ConversationRows list={list} onOpen={() => onOpenChange(false)} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/**
 * Its first row is the page's own, so it's drawn; the learner's conversations under it aren't
 * guessed. It's the open one on the new conversation's page, the only one without a mark
 * (`data-buddy-page`).
 */
export function BuddyConversationsSkeleton() {
  const t = useExtracted();

  return (
    <PageSection aria-hidden="true">
      <PageSectionHeader>
        <span className={PAGE_SECTION_TITLE_CLASS}>{t("Conversations")}</span>
      </PageSectionHeader>
      <ListGroup>
        <ListRow className={cn(CURRENT_ROW_CLASS, "[[data-buddy-page]~*_&]:before:bg-transparent")}>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "The first row of the conversations list: starts a conversation with no questions yet.",
                message: "New conversation",
              })}
            </ListRowTitle>
          </ListRowContent>
          <RowPlus />
        </ListRow>
      </ListGroup>
    </PageSection>
  );
}
