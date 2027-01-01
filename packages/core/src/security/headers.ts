type ResponseHeader = { key: string; value: string };

type RouteHeaders = { headers: ResponseHeader[]; source: string };

/** Spoken answers and calls require same-origin microphone access. */
const PUBLIC_APP_PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=(self)",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "serial=()",
  "hid=()",
  "bluetooth=()",
  "accelerometer=()",
  "gyroscope=()",
  "magnetometer=()",
].join(", ");

const COMMON_HEADERS: ResponseHeader[] = [
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: PUBLIC_APP_PERMISSIONS_POLICY },
];

/**
 * No page of ours opens in anyone's frame but the ones at `framed`, a pattern of a whole path past
 * its first `/`. `X-Frame-Options` has no value that allows a frame, so those go without it.
 *
 * @public
 */
export function getPublicAppSecurityHeaders({ framed }: { framed?: string } = {}): RouteHeaders[] {
  return [
    { headers: COMMON_HEADERS, source: "/:path*" },
    {
      headers: [{ key: "X-Frame-Options", value: "DENY" }],
      source: framed ? `/:path((?!${framed}$).*)` : "/:path*",
    },
    ...(framed
      ? [
          {
            headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }],
            source: `/:path(${framed})`,
          },
        ]
      : []),
  ];
}
