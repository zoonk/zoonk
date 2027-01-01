import { PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { Page, PageHeader, PageHeaderContent, PageSubtitle, PageTitle } from "../_components/page";
import { NO_WAY_BACK } from "./learn-shell";
import { PlaceBack } from "./place-back";

type PageProps = Pick<React.ComponentProps<typeof Page>, "children" | "className" | "measure">;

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

/**
 * Centered on the title's first line. A button is taller than its room here on a phone, so every page's title
 * starts at one height.
 */
function TitleAction({ children }: { children: React.ReactNode }) {
  return children && <div className="mt-1.5 flex h-8 items-center self-start">{children}</div>;
}

/**
 * A title never breaks inside a word to make room for the button that ends its row, which a long word in German or
 * Polish would. Where the two don't fit beside each other, the button goes under it.
 */
const TITLE_ROW_CLASS = "flex-wrap gap-y-2";
const TITLE_SIDE_CLASS = "grow basis-[min-content]";
const WHOLE_WORDS_CLASS = "wrap-break-word";

/** One of the pages the sidebar lists. Its own action ends its title's row. */
export function PlaceRootPage({
  account,
  action,
  children,
  hidesTitleOnPhone = false,
  identity,
  title,
  ...page
}: PageProps & {
  account: React.ReactNode;
  action?: React.ReactNode;
  /** Where the tab under the page already says it, and what's first on the page needs the room. */
  hidesTitleOnPhone?: boolean;
  identity: React.ReactNode;
  title: React.ReactNode;
}) {
  return (
    <>
      <RootBar account={account} identity={identity} />
      <Page {...page}>
        <PageHeader className={cn(TITLE_ROW_CLASS, hidesTitleOnPhone && "max-lg:sr-only")}>
          <PageHeaderContent className={TITLE_SIDE_CLASS}>
            <PageTitle className={WHOLE_WORDS_CLASS}>{title}</PageTitle>
          </PageHeaderContent>
          <div className={hidesTitleOnPhone ? "max-lg:hidden" : "contents"}>
            <TitleAction>{action}</TitleAction>
          </div>
        </PageHeader>
        {children}
      </Page>
    </>
  );
}

/** A page opened from another one, which its way back names. Its actions end the bar. */
export function PlaceChildPage({
  action,
  actions,
  back,
  bar,
  besideParent = false,
  children,
  header,
  readout,
  subtitle,
  title,
  ...page
}: PageProps & {
  /** What can be pressed at the end of the title's row, in place of a `readout`. */
  action?: React.ReactNode;
  actions?: React.ReactNode;
  back: { href: string; label: string };
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  /** From `lg` the page it goes back to is beside it, so the title takes the bar's row. */
  besideParent?: boolean;
  /** Draws the page's title itself, such as beside a picture. */
  header?: React.ReactNode;
  /** The page's one number, at the end of its title's row. */
  readout?: React.ReactNode;
  subtitle?: React.ReactNode;
  title?: React.ReactNode;
}) {
  return (
    <>
      <PageTopBar
        actions={actions}
        back={<PlaceBack {...back} />}
        className={besideParent ? NO_WAY_BACK.computer.bare : undefined}
      />
      <Page {...page}>
        {header ?? (
          <PageHeader className={TITLE_ROW_CLASS}>
            <PageHeaderContent className={TITLE_SIDE_CLASS}>
              <PageTitle className={WHOLE_WORDS_CLASS}>{title}</PageTitle>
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

/** The room of a title that names a record still being read. */
export function PendingTitle() {
  return <Skeleton as="span" className="block h-7 w-56 max-w-full rounded-md" />;
}
