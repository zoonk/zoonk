/**
 * What a slider changes, in the room its longest value takes: that one is in the same cell, unseen,
 * so the text wraps the same way at every value and nothing moves under the finger.
 */
export function Held({
  children,
  longest,
}: {
  children: React.ReactNode;
  longest: React.ReactNode;
}) {
  return (
    <span className="brands-held">
      <span>{children}</span>
      <span aria-hidden="true">{longest}</span>
    </span>
  );
}
