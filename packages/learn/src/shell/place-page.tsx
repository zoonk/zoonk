import { BackLink, PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Page, PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { RowsSkeleton } from "../_components/rows-skeleton";
import { NO_WAY_BACK } from "./learn-shell";
import { PlaceBack } from "./place-back";

/** No `className`: `Page` decides the room between a title and each block under it, the same on every page. */
type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "measure">;

/** Under `lg` there is no sidebar, so the bar says whose place it is and holds the account. */
function RootBar({ account, identity }: { account: React.ReactNode; identity: React.ReactNode }) {
  return (
    <PageTopBar
      actions={
        <div className="contents lg:hidden" data-phone-only="">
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

/** One of the pages the sidebar lists. Its own action ends its title's row. */
export function PlaceRootPage({
  account,
  action,
  children,
  identity,
  title,
  ...page
}: PageProps & {
  account: React.ReactNode;
  action?: React.ReactNode;
  identity: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <>
      <RootBar account={account} identity={identity} />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{title}</PageTitle>
          </PageHeaderContent>
          {action}
        </PageHeader>
        {children}
      </Page>
    </>
  );
}

/** A page opened from another one, which its way back names. Its actions end the bar. */
export function PlaceChildPage({
  actions,
  back,
  bar,
  children,
  subtitle,
  title,
  ...page
}: PageProps & {
  actions?: React.ReactNode;
  back: { href: string; label: string };
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  subtitle?: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <>
      <PageTopBar actions={actions} back={<PlaceBack {...back} />} />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{title}</PageTitle>
            {subtitle && <PageSubtitle>{subtitle}</PageSubtitle>}
          </PageHeaderContent>
        </PageHeader>
        {children}
        {bar}
      </Page>
    </>
  );
}

/** The room of a title that names a record still being read. */
export function PendingTitle() {
  return <Skeleton as="span" className="block h-7 w-56 max-w-full rounded-md" />;
}

/** A `PlaceChildPage` still being read, with the words of it that are known, so nothing moves when it comes. */
export function PlaceChildPageSkeleton({
  back,
  children,
  title,
  ...page
}: Partial<PageProps> & {
  /** The name of the page it goes back to. */
  back?: string;
  title?: React.ReactNode;
}) {
  return (
    <>
      <PageTopBar
        back={
          back ? (
            <BackLink aria-label={back}>{back}</BackLink>
          ) : (
            <Skeleton className="h-3.5 w-24 rounded-sm" />
          )
        }
      />
      <Page {...page}>
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{title ?? <PendingTitle />}</PageTitle>
          </PageHeaderContent>
        </PageHeader>
        {children ?? <RowsSkeleton />}
      </Page>
    </>
  );
}
