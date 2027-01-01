import SwiftUI

/// What a school's students get right, and what its teachers learned. Both are the web's.
struct ResultsIndex: View {
  @Environment(\.openURL) private var openURL

  var body: some View {
    PlacePage(.results) {
      Section {
        Doors {
          Door(
            String(
              localized: "Right answers", table: "Places",
              comment:
                "[accuracy-rate] Opens how many questions the school's students get right."),
            kind: .grades, isOnWeb: true
          ) { openURL(WebAddress.school("results")) }
          Door(
            String(localized: "Teacher training", table: "Places"), kind: .training,
            isOnWeb: true
          ) { openURL(WebAddress.school("results/training")) }
        }
        .listBlock()
      }
    }
  }
}
