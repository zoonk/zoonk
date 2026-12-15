import SwiftUI

/// Main's `EnergyBattery`: Energy as a battery on its side that fills in amber. `.object` is the
/// battery a screen leads with, five cells with the last one part full; `.mark` is the same battery
/// small enough for a row, one fill. `share` and `from` run 0 to 1: with `from`, the charge it
/// gained fills in once, cell by cell. Hidden from VoiceOver; the row or screen says the number.
struct EnergyBattery: View {
  enum Size {
    case mark
    case object
  }

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let share: Double
  var from: Double?
  var size = Size.mark

  @State private var filled = false

  var body: some View {
    BatteryShape(share: share, before: shown, size: size)
      .aspectRatio(100 / 52, contentMode: .fit)
      .flipsForRightToLeftLayoutDirection(true)
      .accessibilityHidden(true)
      .onAppear {
        guard from != nil, !reduceMotion else {
          filled = true
          return
        }

        withAnimation(.easeOut(duration: 0.6).delay(0.15)) {
          filled = true
        }
      }
  }

  private var shown: Double {
    guard let from, !filled else { return share }
    return min(from, share)
  }
}

private struct BatteryShape: View, Animatable {
  let share: Double
  var before: Double
  let size: EnergyBattery.Size

  var animatableData: Double {
    get { before }
    set { before = newValue }
  }

  private var detail:
    (cells: Int, gap: Double, pad: Double, radius: Double, shell: Double, stroke: Double)
  {
    switch size {
    case .mark: (1, 0, 13, 3, 12, 7)
    case .object: (5, 3.5, 9, 3.5, 11, 4)
    }
  }

  var body: some View {
    Canvas { context, canvas in
      let box = CGSize(width: 100, height: 52)
      let cap = CGSize(width: 7, height: 18)
      let scale = min(canvas.width / box.width, canvas.height / box.height)
      context.scaleBy(x: scale, y: scale)

      let (cells, gap, pad, radius, shell, stroke) = detail
      let ink = Color(.foreground).opacity(size == .mark ? 0.55 : 1)
      let body = CGRect(
        x: stroke / 2, y: stroke / 2, width: box.width - cap.width - 3 - stroke,
        height: box.height - stroke)
      context.stroke(
        Path(roundedRect: body, cornerRadius: shell), with: .color(ink), lineWidth: stroke)
      context.fill(
        Path(
          roundedRect: CGRect(
            x: box.width - cap.width - 1, y: (box.height - cap.height) / 2, width: cap.width,
            height: cap.height), cornerRadius: 3),
        with: .color(ink))

      let room = box.width - cap.width - 3 - pad * 2
      let cell = (room - gap * Double(cells - 1)) / Double(cells)
      let height = box.height - pad * 2
      let charge = min(max(before, 0), 1)

      for index in 0..<cells {
        let slot = CGRect(
          x: pad + Double(index) * (cell + gap), y: pad, width: cell, height: height)
        let shape = Path(roundedRect: slot, cornerRadius: radius)
        context.fill(shape, with: .color(.surface3))

        let full = min(max(charge * Double(cells) - Double(index), 0), 1)

        if full > 0 {
          var clipped = context
          clipped.clip(to: shape)
          clipped.fill(
            Path(CGRect(x: slot.minX, y: slot.minY, width: slot.width * full, height: slot.height)),
            with: .color(.energy))
        }
      }
    }
  }
}
