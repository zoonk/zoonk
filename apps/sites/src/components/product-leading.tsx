import { ListRowLeading } from "@zoonk/learn/_components/list-group";
import { ProductMark } from "@zoonk/ui/components/company-mark";

/** A product's picture in a list where some have one. The others keep its room, with nothing in it. */
export function ProductLeading({ image, name }: { image: string | null; name: string }) {
  return (
    <ListRowLeading>
      {image ? <ProductMark image={image} name={name} /> : <span className="size-10" />}
    </ListRowLeading>
  );
}
