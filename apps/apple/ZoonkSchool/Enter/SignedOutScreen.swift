import SwiftUI

/// Where somebody lands before they've signed in to their school.
struct SignedOutScreen: View {
  var body: some View {
    Text(verbatim: "Zoonk")
      .typeStyle(.pageTitle)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(Color(.background))
  }
}
