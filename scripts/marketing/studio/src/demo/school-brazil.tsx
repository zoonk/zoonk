import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { CodeBrazil } from "./school-library";

/** A school in Brazil works in Portuguese whatever language the page is read in. */
export async function CodeBr() {
  return (
    <NextIntlClientProvider locale="pt-BR" messages={await getMessages({ locale: "pt" })}>
      <CodeBrazil />
    </NextIntlClientProvider>
  );
}
