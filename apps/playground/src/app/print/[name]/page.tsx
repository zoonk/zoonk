import { PrintArea } from "@zoonk/print/print-area";
import { SAMPLES } from "@zoonk/print/samples/samples";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense } from "react";

export function generateStaticParams() {
  return SAMPLES.map(({ name }) => ({ name }));
}

async function Sheets({ params }: Pick<PageProps<"/print/[name]">, "params">) {
  const { name } = await params;
  const sample = SAMPLES.find((item) => item.name === name);

  if (!sample) {
    notFound();
  }

  return (
    <main className="bg-muted min-h-dvh p-8">
      <nav className="mb-8 flex flex-wrap gap-4">
        {SAMPLES.map((item) => (
          <Link
            aria-current={item.name === name ? "page" : undefined}
            className="soft-link"
            href={`/print/${item.name}`}
            key={item.name}
          >
            {item.name}
          </Link>
        ))}
      </nav>
      <PrintArea onScreen="paper">
        {sample.items.map(({ content, id }) => (
          <Fragment key={id}>{content}</Fragment>
        ))}
      </PrintArea>
    </main>
  );
}

export default function PrintPage({ params }: PageProps<"/print/[name]">) {
  return (
    <Suspense>
      <Sheets params={params} />
    </Suspense>
  );
}
