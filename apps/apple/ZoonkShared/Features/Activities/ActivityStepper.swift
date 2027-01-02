import SwiftUI

struct ActivityStepper: View {
  let label, value: String
  let decrease, increase: (() -> Void)?

  var body: some View {
    HStack(spacing: 0) {
      change(decrease, positive: false)
      Text(verbatim: value).typeWeight(.medium).frame(minWidth: 76)
        .accessibilityLabel(Text(verbatim: label)).accessibilityValue(Text(verbatim: value))
      change(increase, positive: true)
    }.overlay { RoundedRectangle(cornerRadius: Radius.xl).strokeBorder(Color.border) }
  }

  private func change(_ action: (() -> Void)?, positive: Bool) -> some View {
    Button {
      action?()
    } label: {
      Image(systemName: positive ? "plus" : "minus").frame(width: 44, height: 44).contentShape(
        Rectangle())
    }.buttonStyle(.plain).disabled(action == nil)
      .accessibilityLabel(
        positive
          ? Text(
            "Increase \(label)", tableName: "Activities", comment: "Increase a plan row by one step"
          )
          : Text(
            "Decrease \(label)", tableName: "Activities", comment: "Decrease a plan row by one step"
          ))
  }
}
