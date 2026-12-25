import SwiftUI

/// What stands where a page would be: not reached, or the same answer for what isn't there and what
/// isn't theirs.
struct PageNotRead: View {
  private let error: APIError
  private let retry: () async -> Void

  init(error: APIError, retry: @escaping () async -> Void) {
    self.error = error
    self.retry = retry
  }

  /// Nothing where a page was asked for is one that isn't there. One read before can't be shown for
  /// another reason, such as being another day's.
  init<Value: Equatable & Sendable>(_ read: Resource<Value>) {
    error =
      switch read.state {
      case .failed(let error): error
      case .empty: .notFound
      case .idle, .loaded, .loading: .unavailable
      }
    retry = { await read.refresh() }
  }

  var body: some View {
    if error == .notFound {
      PageNotFound()
    } else {
      PageLoadFailure {
        Label {
          Text("This page didn’t load", tableName: "School")
        } icon: {
          Image(systemName: "wifi.slash")
        }
      } retry: {
        await retry()
      }
    }
  }
}

struct PageNotFound: View {
  var body: some View {
    StateMessage {
      Label {
        Text("Page not found", tableName: "School")
      } icon: {
        Image(systemName: "questionmark.circle")
      }
    }
    .lonePage()
  }
}

/// Where a part of a page would be, in line with the parts that came.
struct PartNotRead: View {
  let read: any CachedResource

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("This part didn’t load", tableName: "School")
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      Button {
        Task { await read.refresh() }
      } label: {
        Text("Try again", tableName: "School")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
