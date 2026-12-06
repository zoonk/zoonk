"use client";

import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { cn } from "@zoonk/ui/lib/utils";
import {
  BookmarkIcon,
  GraduationCapIcon,
  HistoryIcon,
  LibraryIcon,
  NetworkIcon,
  TimerIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { SheetHeader } from "../_components/sheet-header";
import { type AlphabetLink, AlphabetRow } from "../language/units/alphabet-row";
import { LearnLink } from "../learn-link";
import { type JourneyPathLinks } from "./journey-links";
import { JourneyPath } from "./journey-path";
import { JourneyPathList } from "./journey-path-list";
import { PATH_ROW_CLASS, PATH_ROW_LEADING_CLASS } from "./journey-phase-events";

type MoreLinks = Pick<JourneyPathLinks, "exam"> & {
  completedLessons: string | null;
  mindMaps: string | null;
  mocks: string | null;
  savedLessons: string | null;
};

function PathLinkRow({
  children,
  className,
  href,
  icon,
}: {
  children: React.ReactNode;
  className?: string;
  href: string;
  icon: React.ReactNode;
}) {
  return (
    <LearnLink
      className={cn(
        PATH_ROW_CLASS,
        "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
        className,
      )}
      href={href}
    >
      <span aria-hidden="true" className={PATH_ROW_LEADING_CLASS}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      <RowChevron />
    </LearnLink>
  );
}

function FullCourseRow({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <PathLinkRow className="min-h-12" href={href} icon={<LibraryIcon className="size-4" />}>
      {t("See the full course")}
    </PathLinkRow>
  );
}

export function PathSection({
  alphabet,
  children,
  courseHref,
  links,
}: {
  alphabet: { link: AlphabetLink; onSkip: () => Promise<boolean> } | null;
  children?: React.ReactNode;
  courseHref: string | null;
  links: JourneyPathLinks;
}) {
  const t = useExtracted();

  return (
    <PageSection aria-labelledby="journey-path-title">
      <PageSectionHeader>
        <PageSectionTitle id="journey-path-title">{t("Your path")}</PageSectionTitle>
      </PageSectionHeader>

      {children}
      {alphabet && <AlphabetRow alphabet={alphabet.link} onSkip={alphabet.onSkip} />}

      <div className="flex flex-col">
        <JourneyPathList links={links} />
        {courseHref && (
          <div className="border-t">
            <FullCourseRow href={courseHref} />
          </div>
        )}
      </div>
    </PageSection>
  );
}

function MoreRow({
  children,
  href,
  icon,
}: {
  children: React.ReactNode;
  href: string;
  icon: React.ReactNode;
}) {
  return (
    <ListRowLink className="lg:hidden" href={href}>
      <ListRowLeading>
        <ListRowIcon>{icon}</ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowLink>
  );
}

/**
 * What else the plan holds, one row each. `children` lead it at every width; from `lg` the sidebar
 * holds the links, so only those rows stay.
 */
export function MoreSection({
  children,
  hasChildren,
  links,
}: {
  children?: React.ReactNode;
  hasChildren: boolean;
  links: MoreLinks;
}) {
  const t = useExtracted();

  const hasLinks = Boolean(
    links.exam || links.mocks || links.savedLessons || links.completedLessons || links.mindMaps,
  );

  if (!hasLinks && !hasChildren) {
    return null;
  }

  return (
    <PageSection aria-labelledby="plan-more-title" className={cn(!hasChildren && "lg:hidden")}>
      <PageSectionHeader>
        <PageSectionTitle id="plan-more-title">
          {t({
            description:
              "[other-options] A menu or section of other options and links, like an app's “More” menu.",
            message: "More",
          })}
        </PageSectionTitle>
      </PageSectionHeader>

      <ListGroup>
        {children}
        {links.mocks && (
          <MoreRow href={links.mocks} icon={<TimerIcon />}>
            {t("Mock exams")}
          </MoreRow>
        )}
        {links.savedLessons && (
          <MoreRow href={links.savedLessons} icon={<BookmarkIcon />}>
            {t("Saved lessons")}
          </MoreRow>
        )}
        {links.completedLessons && (
          <MoreRow href={links.completedLessons} icon={<HistoryIcon />}>
            {t("Completed lessons")}
          </MoreRow>
        )}
        {links.mindMaps && (
          <MoreRow href={links.mindMaps} icon={<NetworkIcon />}>
            {t("Mind maps")}
          </MoreRow>
        )}
        {links.exam && (
          <MoreRow href={links.exam} icon={<GraduationCapIcon />}>
            {t("About the exam")}
          </MoreRow>
        )}
      </ListGroup>
    </PageSection>
  );
}

export function PhasesSheet({
  links,
  onOpenChange,
  open,
}: {
  links: JourneyPathLinks;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Your path")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <JourneyPath links={links} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
