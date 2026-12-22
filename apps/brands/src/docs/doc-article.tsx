import { type Token, marked } from "marked";
import { CopyCode } from "./copy-code";

/** Each block of our own Markdown; code gets a button to copy it. */
function DocBlock({ token }: { token: Token }) {
  if (token.type === "code") {
    return <CopyCode code={String(token.text)} />;
  }

  // oxlint-disable-next-line react/no-danger -- The Markdown is our own, checked in under public/docs.
  return <div dangerouslySetInnerHTML={{ __html: marked.parser([token]) }} />;
}

export function DocArticle({ markdown }: { markdown: string }) {
  const blocks = marked.lexer(markdown).filter((token) => token.type !== "space");

  return (
    <article className="brands-doc" lang="en">
      {blocks.map((token, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- A page's blocks never move.
        <DocBlock key={index} token={token} />
      ))}
    </article>
  );
}
