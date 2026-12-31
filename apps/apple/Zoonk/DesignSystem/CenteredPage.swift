import SwiftUI

/// A page with nothing to fill in, its words in the middle of the room over its bottom bar. The
/// bar's note takes its room from the blank under them, so they move only when it needs their place.
struct CenteredPage<Content: View>: View {
  let hasNote: Bool
  @ViewBuilder let content: Content

  @State private var contentHeight: CGFloat = 0
  @State private var room: CGFloat = 0
  @State private var roomWithoutNote: CGFloat = 0

  var body: some View {
    ScrollView {
      content
        .onGeometryChange(for: CGFloat.self, of: \.size.height) { contentHeight = $0 }
        .padding(.top, hasNote ? noteRoom : 0)
        .frame(maxWidth: .infinity)
    }
    .defaultScrollAnchor(.center, for: .alignment)
    .scrollBounceBehavior(.basedOnSize)
    .onGeometryChange(for: CGFloat.self, of: \.size.height) {
      room = $0
      if !hasNote { roomWithoutNote = $0 }
    }
  }

  /// As much blank over the words as the note took from under them, up to what's left.
  private var noteRoom: CGFloat {
    min(max(roomWithoutNote - room, 0), max(room - contentHeight, 0))
  }
}
