import { ACADEMY_PATH } from "@zoonk/core/brands/sites/dashboard-paths";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { OutsideToolRow } from "../settings/outside-tool-row";

/** The page outlives the subscription, at the address it always had. */
export function PublicAddress({ address }: { address: string }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <OutsideToolRow
        description={t("Still open. Learners use their own Zoonk plan.")}
        href={ACADEMY_PATH}
        icon={<GlobeIcon aria-hidden="true" />}
        name={address}
      />
    </ListGroup>
  );
}
