import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";

/** A screen's actions pinned at its bottom, for `AuthFrame`'s `footer`: the quiet one, then the main one. The page itself holds the bar, so it stays pinned while the page scrolls. */
export function AuthBar({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="contents [--page-measure:360px] *:self-stretch">
      <BottomBar className="mx-auto" note={note}>
        <BottomBarActions>{children}</BottomBarActions>
      </BottomBar>
    </div>
  );
}
