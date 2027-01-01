type ResponseHeader = { key: string; value: string };

type RouteHeaders = { headers: ResponseHeader[]; source: string };

/** Spoken answers and calls require same-origin microphone access. */
const PERMISSIONS = [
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
];

/**
 * `camera` is only for an app that reads paper with it. No page of ours opens in anyone's frame but the
 * ones at `framed`, a pattern of a whole path past its first `/`. `X-Frame-Options` has no value that
 * allows a frame, so those go without it.
 * @public
 */
export function getPublicAppSecurityHeaders({
  camera = false,
  framed,
}: { camera?: boolean; framed?: string } = {}): RouteHeaders[] {
  const permissions = [camera ? "camera=(self)" : "camera=()", ...PERMISSIONS];

  const common: ResponseHeader[] = [
    { key: "Strict-Transport-Security", value: "max-age=63072000" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Permissions-Policy", value: permissions.join(", ") },
  ];

  return [
    { headers: common, source: "/:path*" },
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
