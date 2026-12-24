/** The page every screen this app shows a person sits in. */
export function AuthMain({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center px-4 pt-28 pb-0 [--page-dock:0px] [--page-gutter:--spacing(4)]">
      {children}
    </main>
  );
}
