import SwiftUI

/// Part of the picture a place ends in, at a glance: on the last question's endings and beside each
/// case on the map. What's beside it says the same in words, so VoiceOver passes it.
struct SmallDrawing: View {
  @Environment(\.colorScheme) private var colorScheme

  let stage: DrawingStage
  let place: Int
  let part: DrawingArea
  /// About the room it gets, which says which of its words are big enough to read.
  let room: CGSize

  var body: some View {
    let icons = stage.icons.count
    let isNight = colorScheme == .dark
    let shapes = stage.book.small(
      part, of: place, scale: min(room.width / part.width, room.height / part.height))

    Canvas { context, size in
      _ = icons
      let scale = min(size.width / part.width, size.height / part.height)
      let painter = DrawingPainter(
        stage: stage, isNight: isNight,
        // Enlarged, lines keep the drawing's own thickness, and small ones stay visible.
        lineScale: scale > 1 ? 1 / scale : max(1, min(2, 0.5 / scale)))

      context.scaleBy(x: scale, y: scale)
      context.translateBy(x: -part.x, y: -part.y)
      context.clip(
        to: Path(CGRect(x: part.x, y: part.y, width: part.width, height: part.height)))
      painter.paint(shapes, in: context)
    }
    .aspectRatio(CGSize(width: part.width, height: part.height), contentMode: .fit)
    .accessibilityHidden(true)
  }
}
