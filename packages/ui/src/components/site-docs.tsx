import { MessageCircleIcon } from "lucide-react";
import { type MarkedToken, type Token, type Tokens, marked } from "marked";
import { type Route } from "next";
import { type ComponentType, type ReactNode } from "react";
import { type DocGroup, FIRST_DOC, getDocMap, getDocPath } from "../lib/site-docs";
import { FoldChevron } from "./collapsible";
import { LoadDocs } from "./load-docs";
import { DocCopy } from "./site-docs-copy";
import { SiteFrame } from "./site-frame";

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

export type DocsLink = ComponentType<{
  "aria-current"?: "page";
  children: ReactNode;
  /** An address of the site's own, with no language in it. */
  href: string;
}>;

type InDocs = { link: DocsLink };

function DocLink({ children, href, link: Link }: InDocs & { children: ReactNode; href: string }) {
  return href.startsWith("/") && !href.includes(".") ? (
    <Link href={href}>{children}</Link>
  ) : (
    <a href={href}>{children}</a>
  );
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
    <figure className="st-docs-ask">
      <figcaption>
        <MessageCircleIcon aria-hidden="true" />
        {ASK_LABEL}
      </figcaption>
      {messages.map((message) => (
        <div key={message}>
          <p>{message}</p>
          <DocCopy text={message} />
        </div>
      ))}
    </figure>
  );
}

function DocTable({ link, table }: InDocs & { table: Tokens.Table }) {
  return (
    <table>
      <thead>
        <tr>
          {table.header.map((cell) => (
            <th key={cell.text}>
              <DocTokens link={link} tokens={cell.tokens} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.map(({ text }) => text).join("|")}>
            {row.map((cell) => (
              <td key={cell.text}>
                <DocTokens link={link} tokens={cell.tokens} />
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

function DocToken({ link, token }: InDocs & { token: Drawn }) {
  switch (token.type) {
    case "blockquote":
      return <Ask quote={token} />;
    case "code":
      return (
        <div className="st-docs-code">
          <pre>
            <Code text={token.text} />
          </pre>
          <DocCopy text={token.text} />
        </div>
      );
    case "codespan":
      return <Code text={token.text} />;
    case "heading": {
      const Tag = token.depth === 1 ? "h1" : "h2";

      return (
        <Tag>
          <DocTokens link={link} tokens={token.tokens} />
        </Tag>
      );
    }
    case "link":
      return (
        <DocLink href={token.href} link={link}>
          <DocTokens link={link} tokens={token.tokens} />
        </DocLink>
      );
    case "list": {
      const Tag = token.ordered ? "ol" : "ul";

      return (
        <Tag>
          <DocTokens link={link} tokens={token.items} />
        </Tag>
      );
    }
    case "list_item":
      return (
        <li>
          <DocTokens link={link} tokens={token.tokens} />
        </li>
      );
    case "paragraph":
      return (
        <p>
          <DocTokens link={link} tokens={token.tokens} />
        </p>
      );
    case "space":
      return null;
    case "strong":
      return (
        <strong>
          <DocTokens link={link} tokens={token.tokens} />
        </strong>
      );
    case "table":
      return <DocTable link={link} table={token} />;
    case "text":
      return token.tokens ? <DocTokens link={link} tokens={token.tokens} /> : token.text;
    default:
      return null;
  }
}

function DocTokens({ link, tokens }: InDocs & { tokens: readonly Token[] }) {
  return tokens.map((token, index) => {
    if (!isDrawn(token)) {
      throw new Error(`The guide can't draw Markdown's “${token.type}” yet`);
    }

    return <DocToken link={link} key={index} token={token} />;
  });
}

function DocArticle({ link, markdown }: InDocs & { markdown: string }) {
  return (
    <article className="st-docs" lang="en">
      <DocTokens link={link} tokens={marked.lexer(markdown)} />
    </article>
  );
}

const GUIDE_NAME = "Docs";
const FIRST_PAGE = "Overview";
const PAGES_ID = "docs-pages";

type NavProps = InDocs & { current: string; map: readonly DocGroup[] };

function DocNavLink({
  current,
  link: Link,
  name,
  slug,
}: InDocs & { current: string; name: string; slug: string }) {
  return (
    <Link aria-current={slug === current ? "page" : undefined} href={getDocPath(slug)}>
      {name}
    </Link>
  );
}

function DocNavLinks({ current, link, map }: NavProps) {
  return (
    <>
      <DocNavLink link={link} current={current} name={FIRST_PAGE} slug={FIRST_DOC} />
      {map.map(({ pages, title }) => (
        <div key={title}>
          <p>{title}</p>
          {pages.map(({ name, slug }) => (
            <DocNavLink link={link} current={current} key={slug} name={name} slug={slug} />
          ))}
        </div>
      ))}
    </>
  );
}

function DocNav({ current, link, map }: NavProps) {
  return (
    <nav aria-label={GUIDE_NAME} className="st-docs-nav" lang="en">
      <DocNavLinks link={link} current={current} map={map} />
    </nav>
  );
}

function DocNavBar({ current, link, map }: NavProps) {
  const name = map.flatMap(({ pages }) => pages).find(({ slug }) => slug === current)?.name;

  return (
    <div className="st-docs-bar" lang="en">
      <button popoverTarget={PAGES_ID} type="button">
        <span className="st-wrap">
          <span>
            <span className="st-docs-bar-name">{GUIDE_NAME}</span>
            {name ?? FIRST_PAGE}
          </span>
          <FoldChevron />
        </span>
      </button>
      <nav
        aria-label={GUIDE_NAME}
        className="st-docs-nav st-docs-sheet"
        id={PAGES_ID}
        popover="auto"
      >
        <div className="st-wrap">
          <DocNavLinks link={link} current={current} map={map} />
        </div>
      </nav>
    </div>
  );
}

/** `index` is the first page's Markdown, whose lists of links are the menu. `paths` are every page's, for `LoadDocs`. */
export function DocPage({
  current,
  footer,
  header,
  index,
  link,
  markdown,
  paths,
  slugs,
}: InDocs & {
  current: string;
  footer: ReactNode;
  header: ReactNode;
  index: string;
  markdown: string;
  paths: readonly Route[];
  slugs: readonly string[];
}) {
  const map = getDocMap(slugs, index);

  return (
    <SiteFrame>
      {header}
      <DocNavBar current={current} link={link} map={map} />
      <div className="st-wrap st-docs-page flex-1">
        <DocNav current={current} link={link} map={map} />
        <main>
          <DocArticle link={link} markdown={markdown} />
        </main>
      </div>
      {footer}
      <LoadDocs paths={paths} />
    </SiteFrame>
  );
}
