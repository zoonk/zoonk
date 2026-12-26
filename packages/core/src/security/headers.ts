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
 * `camera` is only for an app that reads paper with it.
 * @public
 */
export async function getPublicAppSecurityHeaders({
  camera = false,
}: { camera?: boolean } = {}): Promise<RouteHeaders[]> {
  const permissions = [camera ? "camera=(self)" : "camera=()", ...PERMISSIONS];

  return [
    {
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Permissions-Policy", value: permissions.join(", ") },
      ],
      source: "/:path*",
    },
  ];
}
