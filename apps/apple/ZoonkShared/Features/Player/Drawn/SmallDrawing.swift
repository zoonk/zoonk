import SwiftUI

/// Part of the picture a place ends in, at a glance: on the last question's endings and beside each
/// case on the map. What's beside it says the same in words, so VoiceOver passes it.
struct SmallDrawing: View {
  @Environment(\.colorScheme) private var colorScheme

  let stage: DrawingStage
  let place: Int
  let part: DrawingArea

  var body: some View {
    let icons = stage.icons.count
    let isNight = colorScheme == .dark

    Canvas { context, size in
      _ = icons
      let scale = min(size.width / part.width, size.height / part.height)
      let painter = DrawingPainter(
        stage: stage, isNight: isNight, lineScale: max(1, min(2, 0.5 / scale)))

      context.scaleBy(x: scale, y: scale)
      context.translateBy(x: -part.x, y: -part.y)
      context.clip(
        to: Path(CGRect(x: part.x, y: part.y, width: part.width, height: part.height)))
      painter.paint(stage.book.small(part, of: place, scale: scale), in: context)
    }
    .aspectRatio(CGSize(width: part.width, height: part.height), contentMode: .fit)
    .accessibilityHidden(true)
  }
}
