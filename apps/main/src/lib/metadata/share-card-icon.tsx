import { type LucideIcon } from "lucide-react";
import { createElement } from "react";
import { getLucideIconNodes } from "./lucide-icon-nodes";

/** A lucide icon as Satori draws it, with lucide's own defaults. */
export function ShareCardIcon({
  color,
  icon,
  size,
  strokeWidth,
}: {
  color: string;
  icon: LucideIcon;
  size: number;
  strokeWidth: number;
}) {
  return (
    <svg
      fill="none"
      height={size}
      stroke={color}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      width={size}
    >
      {getLucideIconNodes(icon).map(([tag, attributes]) => createElement(tag, attributes))}
    </svg>
  );
}
