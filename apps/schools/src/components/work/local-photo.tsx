/** A photo that's still on this device. */
export function LocalPhoto({
  alt,
  className,
  file,
}: {
  alt: string;
  className: string;
  file: File;
}) {
  return (
    // oxlint-disable-next-line nextjs/no-img-element -- No image service can reach what's on this device.
    <img
      alt={alt}
      className={className}
      ref={(image) => {
        if (!image) {
          return;
        }

        const src = URL.createObjectURL(file);
        image.src = src;
        return () => URL.revokeObjectURL(src);
      }}
    />
  );
}
