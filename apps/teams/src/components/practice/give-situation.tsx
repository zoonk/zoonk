import { Give } from "@/components/give/give";

export function GiveSituation({
  company,
  situation: { id, title },
  today,
  ...button
}: { company: string; situation: { id: string; title: string }; today: Date } & Pick<
  React.ComponentProps<typeof Give>,
  "isMain" | "size"
>) {
  return (
    <Give
      {...button}
      opensByAddress
      company={company}
      from={{ what: { thing: { kind: "situation", situationId: id }, title } }}
      today={today}
    />
  );
}
