import { Fragment } from "react";

/**
 * A link that has to wrap breaks after a slash or a query's separators, never inside a word. Set
 * large, a host alone can be wider than a phone, so `breaksHost` lets it break before its dots too.
 */
export function SoftBreaks({
  breaksHost = false,
  children,
}: {
  breaksHost?: boolean;
  children: string;
}) {
  const parts = children.split(breaksHost ? /(?<=[/?&=])|(?=\.)/u : /(?<=[/?&=])/u);

  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}
