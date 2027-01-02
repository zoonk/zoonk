import SwiftUI

struct LearnerBubble: View {
  let words: String
  var spokenLabel: Text?

  var body: some View {
    if !words.isEmpty {
      ShareRow(share: 0.85, edge: .trailing) {
        Text(verbatim: words)
          .accessibilityLabel(spokenLabel ?? Text(verbatim: words))
          .learnerBubble()
          .textSelection(.enabled)
      }
    }
  }
}

extension View {
  /// Main's `LearnerBubble`: what the learner said, at `.sheetText` on `muted` with its corner by
  /// them tucked in.
  func learnerBubble() -> some View {
    typeStyle(.sheetText)
      .padding(.horizontal, 12)
      .padding(.vertical, 8)
      .background(
        Color.muted,
        in: UnevenRoundedRectangle(
          topLeadingRadius: 12, bottomLeadingRadius: 12,
          bottomTrailingRadius: 4, topTrailingRadius: 12)
      )
  }
}
