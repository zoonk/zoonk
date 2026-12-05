"use client";

import { readDuration, readEasing } from "@zoonk/ui/lib/motion";
import { Component, createRef } from "react";

function piecesOf(box: HTMLElement) {
  return [...box.querySelectorAll<HTMLElement>("[data-slides]")];
}

function pieceBoxes(box: HTMLElement): Map<string, DOMRect> {
  return new Map(
    piecesOf(box).map((piece) => [piece.dataset.slides ?? "", piece.getBoundingClientRect()]),
  );
}

function slideFrom(box: HTMLElement, from: ReadonlyMap<string, DOMRect>) {
  if (globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const timing = { duration: readDuration(box, "base"), easing: readEasing(box, "out") };

  for (const piece of piecesOf(box)) {
    const was = from.get(piece.dataset.slides ?? "");
    const now = piece.getBoundingClientRect();

    if (was && (was.left !== now.left || was.top !== now.top)) {
      const shift = `translate(${was.left - now.left}px, ${was.top - now.top}px)`;
      piece.animate([{ transform: shift }, { transform: "none" }], timing);
    }
  }
}

type SlideProps = React.ComponentProps<"div"> & { arrangement: boolean | number | string };

/**
 * When `arrangement` changes, each piece inside marked `data-slides` with its own name slides from
 * where it was to where the new arrangement draws it, even when React draws it as a new element.
 * With reduced motion the pieces are in place at once.
 */
// oxlint-disable-next-line react/prefer-function-component -- Only a class reads the pieces' places before React takes the old arrangement down (getSnapshotBeforeUpdate has no hook).
export class SlideIntoPlace extends Component<SlideProps> {
  box = createRef<HTMLDivElement>();

  override getSnapshotBeforeUpdate(previous: SlideProps): Map<string, DOMRect> | null {
    const box = this.box.current;
    return box && previous.arrangement !== this.props.arrangement ? pieceBoxes(box) : null;
  }

  override componentDidUpdate(
    _previous: SlideProps,
    _state: unknown,
    from: Map<string, DOMRect> | null,
  ) {
    if (from && this.box.current) {
      slideFrom(this.box.current, from);
    }
  }

  override render() {
    const { arrangement: _arrangement, ...props } = this.props;
    return <div {...props} ref={this.box} />;
  }
}
