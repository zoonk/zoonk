import SwiftUI

/// A rule's forms, each over an example (main's `RuleContrast`).
struct RuleContrast: View {
  let contrast: [PracticeDrill.Contrast]

  var body: some View {
    if !contrast.isEmpty {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(contrast.enumerated()), id: \.offset) { index, row in
          if index > 0 { RowDivider() }

          VStack(alignment: .leading, spacing: 4) {
            label(row.label)
            Text(row.example).foregroundStyle(.mutedForeground)
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityElement(children: .combine)
          .typeStyle(.note)
          .padding(.vertical, 10)
        }
      }
    }
  }

  /// "since + quando começou": the form in ink, what it goes with quiet.
  private func label(_ label: String) -> Text {
    let parts = label.components(separatedBy: " + ")
    let head = Text(parts.first ?? label).fontWeight(.semibold).foregroundStyle(Color(.foreground))

    guard parts.count > 1 else {
      return head
    }

    return Text(
      "\(head)\(Text(verbatim: " + " + parts.dropFirst().joined(separator: " + ")).foregroundStyle(.mutedForeground))"
    )
  }
}
