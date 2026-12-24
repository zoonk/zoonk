import { Give } from "@/components/give/give";

/** The company's one sheet for giving, with this conversation already picked. */
export function GiveSituation({
  company,
  situation: { id, title },
  today,
  ...button
}: { company: string; situation: { id: string; title: string }; today: Date } & Pick<
  React.ComponentProps<typeof Give>,
  "size" | "variant"
>) {
  return (
    <Give
      {...button}
      company={company}
      from={{ what: { thing: { kind: "situation", situationId: id }, title } }}
      today={today}
    />
  );
}
