import { Link } from "@/i18n/navigation";
import { MessageCircleIcon } from "lucide-react";
import { type MarkedToken, type Token, type Tokens, marked } from "marked";
import { type ReactNode } from "react";
import { CopyButton } from "./copy-button";
import { findDocByPath, getDocPath } from "./slugs";

/** What our Markdown is made of. Anything else fails the build. */
const DRAWN = [
  "blockquote",
  "code",
  "codespan",
  "heading",
  "link",
  "list",
  "list_item",
  "paragraph",
  "space",
  "strong",
  "table",
  "text",
] as const;

type Drawn = Extract<MarkedToken, { type: (typeof DRAWN)[number] }>;

function isDrawn(token: Token): token is Drawn {
  return DRAWN.some((type) => type === token.type);
}

/** The guide's own pages open at once, already loaded; anything else is a plain link. */
function DocLink({ children, href }: { children: ReactNode; href: string }) {
  const slug = findDocByPath(href);

  if (slug) {
    return <Link href={getDocPath(slug)}>{children}</Link>;
  }

  return href === "/" ? <Link href="/">{children}</Link> : <a href={href}>{children}</a>;
}

const ASK_LABEL = "Ask your AI";

/** A quote in the guide is something to say to an AI: one message, or a list of them. */
function Ask({ quote }: { quote: Tokens.Blockquote }) {
  const messages = quote.tokens
    .filter((token) => isDrawn(token))
    .flatMap((token) => {
      if (token.type === "list") {
        return token.items.map(({ text }) => text);
      }

      return token.type === "paragraph" ? [token.text] : [];
    });

  return (
    <figure className="brands-ask">
      <figcaption>
        <MessageCircleIcon aria-hidden="true" />
        {ASK_LABEL}
      </figcaption>
      {messages.map((message) => (
        <div key={message}>
          <p>{message}</p>
          <CopyButton text={message} />
        </div>
      ))}
    </figure>
  );
}

function DocTable({ table }: { table: Tokens.Table }) {
  return (
    <table>
      <thead>
        <tr>
          {table.header.map((cell) => (
            <th key={cell.text}>
              <DocTokens tokens={cell.tokens} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.map(({ text }) => text).join("|")}>
            {row.map((cell) => (
              <td key={cell.text}>
                <DocTokens tokens={cell.tokens} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A line can break after a hyphen, which would cut an option such as `--days` in two. */
function Code({ text }: { text: string }) {
  const words = [...text.matchAll(/\s+|\S+/gu)];

  return (
    <code>
      {words.map(({ 0: word, index }) =>
        word.startsWith("-") ? (
          <span className="whitespace-nowrap" key={index}>
            {word}
          </span>
        ) : (
          word
        ),
      )}
    </code>
  );
}

function DocToken({ token }: { token: Drawn }) {
  switch (token.type) {
    case "blockquote":
      return <Ask quote={token} />;
    case "code":
      return (
        <div className="brands-code">
          <pre>
            <Code text={token.text} />
          </pre>
          <CopyButton text={token.text} />
        </div>
      );
    case "codespan":
      return <Code text={token.text} />;
    case "heading": {
      const Tag = token.depth === 1 ? "h1" : "h2";

      return (
        <Tag>
          <DocTokens tokens={token.tokens} />
        </Tag>
      );
    }
    case "link":
      return (
        <DocLink href={token.href}>
          <DocTokens tokens={token.tokens} />
        </DocLink>
      );
    case "list": {
      const Tag = token.ordered ? "ol" : "ul";

      return (
        <Tag>
          <DocTokens tokens={token.items} />
        </Tag>
      );
    }
    case "list_item":
      return (
        <li>
          <DocTokens tokens={token.tokens} />
        </li>
      );
    case "paragraph":
      return (
        <p>
          <DocTokens tokens={token.tokens} />
        </p>
      );
    case "space":
      return null;
    case "strong":
      return (
        <strong>
          <DocTokens tokens={token.tokens} />
        </strong>
      );
    case "table":
      return <DocTable table={token} />;
    case "text":
      return token.tokens ? <DocTokens tokens={token.tokens} /> : token.text;
    default:
      return null;
  }
}

function DocTokens({ tokens }: { tokens: readonly Token[] }) {
  return tokens.map((token, index) => {
    if (!isDrawn(token)) {
      throw new Error(`The guide can't draw Markdown's “${token.type}” yet`);
    }

    // oxlint-disable-next-line react/no-array-index-key -- A page's words never move.
    return <DocToken key={index} token={token} />;
  });
}

export function DocArticle({ markdown }: { markdown: string }) {
  return (
    <article className="brands-doc" lang="en">
      <DocTokens tokens={marked.lexer(markdown)} />
    </article>
  );
}
