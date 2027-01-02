import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { isValidElement } from "react";
import { Page, PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { RowsSkeleton } from "../_components/rows-skeleton";
import { SIDE_DETAIL_TITLE_CLASS } from "../_components/side-detail";
import { NO_WAY_BACK } from "./learn-shell";
import { PlaceBack } from "./place-back";

/** No `className`: `Page` decides the room between a title and each block under it, the same on every page. */
type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "measure">;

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
      back={<div className={cn("contents", NO_WAY_BACK.beside.back)}>{back}</div>}
      className={NO_WAY_BACK.beside.bare}
      {...bar}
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

export function PlaceRootPage({
  account,
  action,
  children,
  hasTitle = true,
  identity,
  search,
  title,
  ...page
}: PageProps & {
  account: React.ReactNode;
  action?: React.ReactNode;
  /** False where what the page opens with says it better; its title is then for a screen reader. */
  hasTitle?: boolean;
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
          // With large text the action goes under the title, whose words then end where they should.
          <PageHeader className="flex-wrap">
            <PageHeaderContent className="max-w-full">
              <PageTitle>{title}</PageTitle>
            </PageHeaderContent>
            {action}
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
  actions,
  back,
  bar,
  children,
  header,
  pane,
  subtitle,
  title,
  ...page
}: PageProps & {
  actions?: React.ReactNode;
  /** Where it leads back to, or a way back of its own. */
  back: React.ReactElement | { href: string; label: string };
  bar?: React.ReactNode;
  /** Draws the page's title itself, such as beside a picture. */
  header?: React.ReactNode;
  pane?: Pane;
  subtitle?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <>
      <ChildBar
        actions={actions}
        back={isValidElement(back) ? back : <PlaceBack {...back} />}
        pane={pane}
      />
      <Page {...page}>
        {header ?? (
          <PageHeader>
            <PageHeaderContent>
              <PageTitle
                className={pane && PANE_TITLE_CLASS}
                // Focus lands here when what was pressed left with the page before it.
                tabIndex={pane && -1}
              >
                {title}
              </PageTitle>
              {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
            </PageHeaderContent>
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
