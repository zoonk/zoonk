import { PasskeyScreen } from "./passkey-screen";

export default function PasskeyPage({ searchParams }: PageProps<"/auth/[locale]/passkey">) {
  return <PasskeyScreen searchParams={searchParams} />;
}
