/** One thing about a website, alone on its page: what it's about to bring, or that it's being read. */
export function WebsitePanel({
  children,
  mark,
}: {
  children?: React.ReactNode;
  mark: React.ReactNode;
}) {
  return (
    <div className="bg-muted flex min-h-80 flex-col items-center justify-center gap-5 rounded-2xl px-6 py-14 text-center lg:min-h-104">
      {mark}
      {children && <div className="flex flex-col items-center gap-2">{children}</div>}
    </div>
  );
}
