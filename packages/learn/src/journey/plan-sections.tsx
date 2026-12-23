"use client";

import { cn } from "@zoonk/ui/lib/utils";
import {
  BookOpenIcon,
  GraduationCapIcon,
  HistoryIcon,
  NetworkIcon,
  StoreIcon,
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
import { QuietDisclosure } from "../_components/quiet-disclosure";
import { type AlphabetLink, AlphabetRow } from "../language/units/alphabet-row";
import { usePlanScreen } from "../plan/plan-context";
import { type JourneyPathLinks } from "./journey-links";
import { JourneyPathList } from "./journey-path-list";

type MoreLinks = Pick<JourneyPathLinks, "exam"> & {
  brands: string | null;
  lessons: string | null;
  mindMaps: string | null;
  mocks: string | null;
};

/** The plan's path. Its rows say what it is, so its title is for screen readers. */
export function PathSection({
  alphabet,
  links,
}: {
  alphabet: { link: AlphabetLink; onSkip: () => Promise<boolean> } | null;
  links: JourneyPathLinks;
}) {
  const t = useExtracted();

  return (
    <PageSection aria-labelledby="journey-path-title">
      <PageSectionHeader className="sr-only">
        <PageSectionTitle id="journey-path-title">{t("Your path")}</PageSectionTitle>
      </PageSectionHeader>

      {alphabet && <AlphabetRow alphabet={alphabet.link} onSkip={alphabet.onSkip} />}

      <JourneyPathList links={links} />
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
    links.exam || links.mocks || links.lessons || links.mindMaps || links.brands,
  );

  if (!hasLinks && !hasChildren) {
    return null;
  }

  return (
    <PageSection aria-labelledby="plan-more-title" className={cn(!hasChildren && "lg:hidden")}>
      <PageSectionHeader className={hasLinks ? "lg:sr-only" : "sr-only"}>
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
            {t("Mock exam")}
          </MoreRow>
        )}
        {links.lessons && (
          <MoreRow href={links.lessons} icon={<HistoryIcon />}>
            {t("Your lessons")}
          </MoreRow>
        )}
        {links.mindMaps && (
          <MoreRow href={links.mindMaps} icon={<NetworkIcon />}>
            {t("Mind maps")}
          </MoreRow>
        )}
        {links.exam && (
          <MoreRow href={links.exam} icon={<GraduationCapIcon />}>
            {t("Your exam")}
          </MoreRow>
        )}
        {links.brands && (
          <MoreRow href={links.brands} icon={<StoreIcon />}>
            {t("Brands")}
          </MoreRow>
        )}
      </ListGroup>
    </PageSection>
  );
}

export function ProductCourses({ links }: { links: JourneyPathLinks }) {
  const t = useExtracted();
  const { plan } = usePlanScreen();

  return plan.productCourses?.map(({ chapters, courseId }) => {
    const [latest, ...older] = chapters;

    if (!latest) {
      return null;
    }

    function chapterRow({ chapterId, title }: (typeof chapters)[number]) {
      return (
        <ListRowLink href={links.chapter(chapterId)} key={chapterId}>
          <ListRowLeading>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{title}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      );
    }

    return (
      <PageSection key={courseId}>
        {chapterRow(latest)}
        {older.length > 0 && (
          <QuietDisclosure
            label={t("{count, plural, one {# more chapter} other {# more chapters}}", {
              count: older.length,
            })}
          >
            <ListGroup>{older.map((chapter) => chapterRow(chapter))}</ListGroup>
          </QuietDisclosure>
        )}
      </PageSection>
    );
  });
}
