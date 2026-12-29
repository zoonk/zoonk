/**
 * What only someone with a session has, held back from the first paint for everyone else, whose page
 * never draws it. The mark tells the frame, and the check of our static pages, that it's hidden.
 */
export function SignedInOnly({ children }: { children: React.ReactNode }) {
  return (
    <div className="signed-in:contents hidden" data-signed-in-only>
      {children}
    </div>
  );
}
