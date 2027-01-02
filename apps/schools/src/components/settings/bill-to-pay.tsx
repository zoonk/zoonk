import { Surface } from "@zoonk/learn/_components/surface";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";

/** A bill nobody paid yet, and Stripe's page where any card can pay it. */
export async function BillToPay({
  children,
  icon,
  url,
}: {
  children: string;
  icon: React.ReactNode;
  url: string;
}) {
  const t = await getExtracted();

  return (
    <Surface className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3 [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0">
        {icon}
        <p className="text-reading">{children}</p>
      </div>
      <a className={buttonVariants({ size: "lg" })} href={url}>
        {t({ description: "Opens the page to pay an invoice.", message: "Pay now" })}
      </a>
    </Surface>
  );
}
