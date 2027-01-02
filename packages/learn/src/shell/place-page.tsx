import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { isValidElement } from "react";
import { Page, PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { RowsSkeleton } from "../_components/rows-skeleton";
import { SIDE_DETAIL_TITLE_CLASS } from "../_components/side-detail";
import {
  WHOLE_TITLE_CLASS,
  WHOLE_TITLE_ROW_CLASS,
  WHOLE_TITLE_SIDE_CLASS,
} from "../_components/whole-title";
import { NO_WAY_BACK } from "./learn-shell";
import { PlaceBack } from "./place-back";

/** No `className`: `Page` decides the room between a title and each block under it, the same on every page. */
type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "fills" | "measure">;

/**
 * How a page stands beside a list (`ListDetailSplit`): `first` is what the list opened, whose way back is the list
 * itself, and `inner` was opened from there, so it leads back to it.
 */
type Pane = "first" | "inner";

const PANE_TITLE_CLASS = cn("outline-none", SIDE_DETAIL_TITLE_CLASS);

function ChildBar({
  back,
  pane,
  ...bar
}: React.ComponentProps<typeof PageTopBar> & { pane?: Pane }) {
  return pane === "first" ? (
    <PageTopBar
      {...bar}
      back={<div className={cn("contents", NO_WAY_BACK.beside.back)}>{back}</div>}
      className={NO_WAY_BACK.beside.bare}
    />
  ) : (
    <PageTopBar back={back} {...bar} />
  );
}

/** Under `lg` there is no sidebar, so the bar says whose place it is and holds the account. */
function RootBar({
  account,
  identity,
  search,
}: {
  account: React.ReactNode;
  identity: React.ReactNode;
  search?: React.ReactNode;
}) {
  return (
    <PageTopBar
      actions={
        <div className="contents lg:hidden" data-phone-only="">
          {search}
          {account}
        </div>
      }
      back={
        <div className="-ms-1 min-w-0 lg:hidden" data-phone-only="">
          {identity}
        </div>
      }
      className={NO_WAY_BACK.computer.bare}
    />
  );
}

/**
 * Centered on the title's first line. A button is taller than its room here on a phone, so every page's title
 * starts at one height.
 */
function TitleAction({ children }: { children: React.ReactNode }) {
  return children && <div className="mt-1.5 flex h-8 items-center self-start">{children}</div>;
}

/** One of the pages the sidebar lists. Its own action ends its title's row. */
export function PlaceRootPage({
  account,
  action,
  children,
  hasTitle = true,
  hidesTitleOnPhone = false,
  identity,
  search,
  title,
  ...page
}: PageProps & {
  account: React.ReactNode;
  action?: React.ReactNode;
  /** False where what the page opens with says it better; its title is then for a screen reader. */
  hasTitle?: boolean;
  /** Where the tab under the page already says it, and what's first on the page needs the room. */
  hidesTitleOnPhone?: boolean;
  identity: React.ReactNode;
  /** Beside the account under `lg`, as the sidebar has its own. */
  search?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <>
      <RootBar account={account} identity={identity} search={search} />
      <Page {...page}>
        {hasTitle ? (
          <PageHeader className={cn(WHOLE_TITLE_ROW_CLASS, hidesTitleOnPhone && "max-lg:sr-only")}>
            <PageHeaderContent className={WHOLE_TITLE_SIDE_CLASS}>
              <PageTitle className={WHOLE_TITLE_CLASS}>{title}</PageTitle>
            </PageHeaderContent>
            <div className={hidesTitleOnPhone ? "max-lg:hidden" : "contents"}>
              <TitleAction>{action}</TitleAction>
            </div>
          </PageHeader>
        ) : (
          <h1 className="sr-only">{title}</h1>
        )}
        {children}
      </Page>
    </>
  );
}

export function PlaceChildPage({
  action,
  actions,
  back,
  bar,
  besideParent = false,
  children,
  header,
  pane,
  readout,
  subtitle,
  title,
  ...page
}: PageProps & {
  /** What can be pressed at the end of the title's row, in place of a `readout`. */
  action?: React.ReactNode;
  actions?: React.ReactNode;
  /** Where it leads back to, or a way back of its own. */
  back: React.ReactElement | { href: string; label: string };
  bar?: React.ReactNode;
  /** From `lg` the page it goes back to is beside it, so the title takes the bar's row. */
  besideParent?: boolean;
  /** Draws the page's title itself, such as beside a picture. */
  header?: React.ReactNode;
  pane?: Pane;
  /** The page's one number, at the end of its title's row. */
  readout?: React.ReactNode;
  subtitle?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <>
      <ChildBar
        actions={actions}
        back={isValidElement(back) ? back : <PlaceBack {...back} />}
        className={besideParent ? NO_WAY_BACK.computer.bare : undefined}
        pane={pane}
      />
      <Page {...page}>
        {header ?? (
          <PageHeader className={WHOLE_TITLE_ROW_CLASS}>
            <PageHeaderContent className={WHOLE_TITLE_SIDE_CLASS}>
              <PageTitle
                className={cn(WHOLE_TITLE_CLASS, pane && PANE_TITLE_CLASS)}
                // Focus lands here when what was pressed left with the page before it.
                tabIndex={pane && -1}
              >
                {title}
              </PageTitle>
              {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
            </PageHeaderContent>
            {readout}
            <TitleAction>{action}</TitleAction>
          </PageHeader>
        )}
        {children}
        {bar}
      </Page>
    </>
  );
}

export function PendingTitle() {
  return <Skeleton as="span" className="block h-7 w-56 max-w-full rounded-md" />;
}

export function PlaceChildPageSkeleton({
  back,
  children,
  pane,
  title,
  ...page
}: Partial<PageProps> & { back?: string; pane?: Pane; title?: React.ReactNode }) {
  return (
    <>
      <ChildBar
        back={
          back ? (
            <BackLink aria-label={back}>{back}</BackLink>
          ) : (
            <Skeleton className="h-3.5 w-24 rounded-sm" />
          )
        }
        pane={pane}
      />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle className={pane && PANE_TITLE_CLASS}>{title ?? <PendingTitle />}</PageTitle>
          </PageHeaderContent>
        </PageHeader>
        {children ?? <RowsSkeleton />}
      </Page>
    </>
  );
}
