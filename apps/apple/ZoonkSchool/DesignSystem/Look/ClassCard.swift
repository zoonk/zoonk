import SwiftUI
import ZoonkSchoolCore

/// One class, which opens it. A name that's whole in its circle isn't said again under it, where what
/// it's about goes instead.
struct ClassCard: View {
  let name: String
  /// What's next there, or who teaches it.
  var about: String?
  var state = ClassCircle.State.plain
  /// How many children nobody explained.
  var needed = 0
  var crest: SchoolCrest?
  /// One small thing more, such as when it's next.
  var line: String?
  let open: () -> Void

  @Environment(\.horizontalSizeClass) private var sizeClass

  /// The circle has less than its whole name.
  static func isCut(_ name: String) -> Bool {
    classMark(name) != name.filter { !$0.isWhitespace }
  }

  var body: some View {
    let circle = ClassCircle(
      name: name, state: state, needed: needed, crest: crest, isOnCard: true)

    Button(action: open) {
      PictureCard(name: Self.isCut(name) ? name : about ?? "", isSmall: sizeClass != .regular) {
        side in
        circle.sized(side)
      } corner: {
        EmptyView()
      } foot: {
        if let line {
          Text(verbatim: line)
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
            .multilineTextAlignment(.center)
        }
      }
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: [circle.words, about == line ? nil : about, line].compactMap(\.self).filter {
          !$0.isEmpty
        }
        .joined(separator: ", "))
    )
    .accessibilityAddTraits(.isButton)
    .accessibilityAction(.default, open)
  }
}
