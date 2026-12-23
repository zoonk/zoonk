import { type ReactNode } from "react";

/** Nothing on the page may fetch or run: a set holds children's records. */
const POLICY = "default-src 'none'; font-src file:; img-src data:; style-src 'unsafe-inline'";

function Styles({ css }: { css: string }) {
  // oxlint-disable-next-line react/no-danger -- Our own stylesheet and page names, as React would escape their quotes.
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

export async function toMarkup(content: ReactNode): Promise<string> {
  // A static import of `react-dom/server` fails Next.js's build.
  const { renderToStaticMarkup } = await import("react-dom/server");
  return renderToStaticMarkup(content);
}

export async function toPrintPage({
  documents,
  lang,
  numbering,
  styles,
  title,
}: {
  documents: string;
  lang: string;
  numbering: string;
  styles: string;
  title: string;
}): Promise<string> {
  const page = await toMarkup(
    <html lang={lang}>
      {/* oxlint-disable-next-line next/no-head-element -- A file for the printer, not a page of an app. */}
      <head>
        <meta charSet="utf-8" />
        <meta content={POLICY} httpEquiv="Content-Security-Policy" />
        <title>{title}</title>
        <Styles css={styles} />
      </head>
      <body style={{ margin: 0 }}>
        {/* oxlint-disable-next-line react/no-danger -- Each document's markup, which React already escaped. */}
        <main dangerouslySetInnerHTML={{ __html: documents }} />
        <Styles css={numbering} />
      </body>
    </html>,
  );

  return `<!doctype html>${page}`;
}
