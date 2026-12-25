import SwiftUI

/// A page drawn from one read: its title at once, then what the school answers.
struct OwnPage<Value: Equatable & Sendable, Content: View>: View {
  let title: String
  let read: Resource<Value>
  @ViewBuilder let content: (Value) -> Content

  init(
    _ title: String, _ read: Resource<Value>, @ViewBuilder content: @escaping (Value) -> Content
  ) {
    self.title = title
    self.read = read
    self.content = content
  }

  var body: some View {
    Group {
      switch read.state {
      case .loaded(let value):
        ZoonkList {
          Section {
            PageHeader(title)
          }

          content(value)
        }
      case .failed(let error):
        PageNotRead(error: error) { await read.refresh() }
      case .idle, .loading, .empty:
        PageLoading()
      }
    }
    .barTitleAfterHero(title)
    .loads(read)
  }
}

/// What stands where a page would be: not reached, or the same answer for what isn't there and what
/// isn't theirs.
struct PageNotRead: View {
  let error: APIError
  let retry: () async -> Void

  var body: some View {
    if error == .notFound {
      StateMessage {
        Label {
          Text("Page not found", tableName: "Study")
        } icon: {
          Image(systemName: "questionmark.circle")
        }
      }
      .lonePage()
    } else {
      PageLoadFailure {
        Label {
          Text("This page didn’t load", tableName: "Study")
        } icon: {
          Image(systemName: "wifi.slash")
        }
      } retry: {
        await retry()
      }
    }
  }
}
