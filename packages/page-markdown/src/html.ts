import { type Element, type ElementContent, type Nodes, type RootContent } from "hast";

export function isElement(node: Nodes | undefined): node is Element {
  return node?.type === "element";
}

function getChildren(node: Nodes): RootContent[] {
  return "children" in node ? node.children : [];
}

export function findAll(node: Nodes, matches: (node: Element) => boolean): Element[] {
  return [
    ...(isElement(node) && matches(node) ? [node] : []),
    ...getChildren(node).flatMap((child) => findAll(child, matches)),
  ];
}

export function getText(node: Nodes): string {
  return node.type === "text"
    ? node.value
    : getChildren(node)
        .map((child) => getText(child))
        .join("");
}

export function getAttribute(node: Element | undefined, name: string): string | null {
  const value = node?.properties[name];
  return typeof value === "string" ? value : null;
}

export function text(value: string): ElementContent {
  return { type: "text", value };
}

export function element(
  tagName: string,
  children: ElementContent[],
  properties: Element["properties"] = {},
): Element {
  return { children, properties, tagName, type: "element" };
}
