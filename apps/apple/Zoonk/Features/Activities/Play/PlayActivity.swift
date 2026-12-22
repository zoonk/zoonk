import SwiftUI

extension ActivityRenderer {
  static let play = ActivityRenderer(template: PlayFields.template) {
    (context, _: PlayFields) in
    PlayCanvas(score: context.score)
  }
}

private struct PlayCanvas: View {
  let score: PlayScore?

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(score?.parts ?? []) { part in
        Text(verbatim: part.title ?? part.key)
      }
    }
  }
}
