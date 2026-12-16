import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";

/**
 * A stat on Statistics: its mark, its name and its value, opening its page. Each row measures
 * something else, so a meter beside the value would compare nothing.
 */
export function StatRow({
  href,
  mark,
  title,
  value,
}: {
  href?: string;
  mark: React.ReactNode;
  title: React.ReactNode;
  /** "–" while there's nothing to show. */
  value: React.ReactNode;
}) {
  const content = (
    <>
      <ListRowLeading className="w-6 [&_.lucide]:size-3.5">{mark}</ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="[&:lang(ja)]:[word-break:auto-phrase]">{title}</ListRowTitle>
        </ListRowContent>
        <ListRowTrailing>
          <span className="text-foreground stacked:text-start text-end font-medium">{value}</span>
        </ListRowTrailing>
      </ListRowBody>
    </>
  );

  return href ? (
    <ListRowLink className="@max-2xs:gap-2" href={href} prefetch>
      {content}
    </ListRowLink>
  ) : (
    <ListRow className="@max-2xs:gap-2">{content}</ListRow>
  );
}
