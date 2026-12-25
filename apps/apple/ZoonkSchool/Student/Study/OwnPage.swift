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
