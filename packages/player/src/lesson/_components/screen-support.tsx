export function ScreenSupport({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 empty:hidden lg:gap-4" data-slot="lesson-screen-support">
      {children}
    </div>
  );
}
