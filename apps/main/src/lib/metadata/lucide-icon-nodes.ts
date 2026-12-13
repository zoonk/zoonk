import { type LucideIcon, type LucideIconData } from "lucide-react";
import { isValidElement } from "react";

type IconRender = { render: (props: object, ref: null) => unknown };

function hasRender(icon: object): icon is IconRender {
  return "render" in icon && typeof icon.render === "function";
}

/**
 * lucide's drawing component is a client module that reads a React context, so Satori can't call
 * it. The icon's `forwardRef` wrapper hands it the icon's own shapes, so they're read from there.
 */
export function getLucideIconNodes(icon: LucideIcon): LucideIconData["node"] {
  const element = hasRender(icon) ? icon.render({}, null) : null;

  return isValidElement<{ icon?: LucideIconData }>(element) ? (element.props.icon?.node ?? []) : [];
}
