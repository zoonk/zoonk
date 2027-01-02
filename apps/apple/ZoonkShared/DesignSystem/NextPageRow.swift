import SwiftUI

struct NextPageTrigger: Equatable {
  let cursor: String
  let isRefreshing: Bool
}

/// Shown while there's more, so reaching it loads the next page.
struct NextPageRow: View {
  let failure: APIError?
  let retry: @MainActor () async -> Void

  var body: some View {
    if let failure {
      Button {
        Task { await retry() }
      } label: {
        Label {
          Text(
            "Try again", tableName: "DesignSystem",
            comment: "Loads a page that didn't load again")
        } icon: {
          Image(systemName: failure == .network ? "wifi.exclamationmark" : "arrow.clockwise")
        }
      }
    } else {
      ProgressView()
        .frame(maxWidth: .infinity)
    }
  }
}
