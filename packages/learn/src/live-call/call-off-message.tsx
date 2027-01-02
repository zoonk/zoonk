/** A whole screen saying a call can't go on. */
export function CallOffMessage({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <div className="flex flex-col gap-2" role="alert">
      {title && <p className="text-title">{title}</p>}
      {children}
    </div>
  );
}
