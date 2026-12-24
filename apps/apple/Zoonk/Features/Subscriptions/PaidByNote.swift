import SwiftUI

/// Main's `PaidByNote`: who pays for what somebody learns alone, and that it's still only theirs.
struct PaidByNote: View {
  let company: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Image(systemName: "lock")
        .accessibilityHidden(true)

      Text(
        "\(company) pays for this and can’t see it", tableName: "Subscriptions",
        comment:
          "Under the box where somebody types what they want to learn, and on their subscription page, when the company they work for pays for it. The argument is that company."
      )
      .fixedSize(horizontal: false, vertical: true)
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
  }
}
