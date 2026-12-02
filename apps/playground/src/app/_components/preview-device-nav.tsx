import { PREVIEW_DEVICES } from "../_utils/gallery-params";
import { TabNav } from "./tab-nav";

const DEVICE_LABELS = { desktop: "Desktop", phone: "Phone" } as const;

type PreviewDevice = (typeof PREVIEW_DEVICES)[number];

export function PreviewDeviceNav({
  device,
  hrefFor,
  src,
}: {
  device: PreviewDevice;
  hrefFor: (device: PreviewDevice) => string;
  src: string;
}) {
  return (
    <>
      <TabNav
        label="Device"
        options={PREVIEW_DEVICES.map((option) => ({
          href: hrefFor(option),
          isActive: option === device,
          label: DEVICE_LABELS[option],
        }))}
      />

      <a
        className="text-muted-foreground text-compact hit-area relative underline-offset-4 hover:underline"
        href={src}
        rel="noreferrer"
        target="_blank"
      >
        Open alone
      </a>
    </>
  );
}
