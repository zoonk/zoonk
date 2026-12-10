import SwiftUI

/// A map opened from a link, without a goal: a public map's page or a private map someone shared,
/// in the reader's page, picture or text. A signed-in learner keeps a public one in their maps.
struct LinkedMindMapScreen: View {
  enum Link: Hashable {
    case page(slug: String)
    case shared(code: String)
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(OwnMindMapsStore.self) private var store

  let link: Link

  @State private var shown = MindMapPage.Shown.map
  @State private var zoomed: ZoomedPicture?

  var body: some View {
    NavigationStack {
      Group {
        switch link {
        case .page(let slug):
          let map = store.publicMap(slug: slug)

          page(
            map.state.map { MindMapContent(title: $0.title, outline: $0.outline, image: $0.image) }
          )
          // The learner's maps say whether they keep this one.
          .loads(map, store.list, refreshable: false)
          .taskAction(isShown: map.value != nil) {
            PublicMapSaveButton(slug: slug)
          }
          .taskOptions(
            isShown: map.value != nil,
            label: Text("Map options", tableName: "MindMaps", comment: "The learner's map's menu")
          ) {
            ShareLink(item: MindMapLinks.publicMap(slug: slug)) {
              shareLabel
            }
          }
        case .shared(let code):
          let map = store.sharedMap(code: code)

          page(map.state.map { shared(code: code, map: $0) })
            .loads(map, refreshable: false)
            .taskAction(isShown: map.value != nil) {
              ShareLink(item: MindMapLinks.sharedMap(code: code)) {
                shareLabel
              }
            }
        }
      }
      .taskClose {
        Button(role: .close) {
          dismiss()
        } label: {
          Label {
            Text("Close", tableName: "MindMaps")
          } icon: {
            Image(systemName: "xmark")
          }
        }
        .keyboardShortcut(.cancelAction)
      }
    }
    .fullScreenCover(item: $zoomed) { zoomed in
      NavigationStack {
        ZoomableRemoteImage(url: zoomed.url, title: zoomed.title)
          .taskTitle(Text(zoomed.title))
          .taskClose {
            Button(role: .close) {
              self.zoomed = nil
            } label: {
              Label {
                Text("Close", tableName: "MindMaps")
              } icon: {
                Image(systemName: "xmark")
              }
            }
            .keyboardShortcut(.cancelAction)
          }
      }
      .zoonkStyles()
    }
  }

  @ViewBuilder
  private func page(_ state: LoadState<MindMapContent>) -> some View {
    switch state {
    case .loaded(let content):
      MindMapPage(content: content, shown: $shown) { url in
        zoomed = ZoomedPicture(url: url, title: content.title)
      }
      .taskTitle(Text(content.title))
    case .failed(.notFound), .empty:
      StateMessage {
        Label {
          Text("This map isn't available anymore.", tableName: "MindMaps")
        } icon: {
          KindMark(kind: .mindMap)
        }
      }
      .lonePage()
    case .failed:
      MindMapUnreachable {
        Task { await refresh() }
      }
    case .idle, .loading:
      ProgressView()
    }
  }

  private func shared(code: String, map: SharedMindMap) -> MindMapContent {
    let picture = map.image.map { size in
      let url = store.sharedPicture(code: code)

      return MindMapContent.Picture(
        url: url,
        thumbnail: url.appending(queryItems: [URLQueryItem(name: "size", value: "thumbnail")]),
        width: size.width, height: size.height)
    }

    return MindMapContent(title: map.title, outline: map.outline, picture: picture)
  }

  private func refresh() async {
    switch link {
    case .page(let slug): await store.publicMap(slug: slug).refresh()
    case .shared(let code): await store.sharedMap(code: code).refresh()
    }
  }

  private var shareLabel: some View {
    Label {
      Text("Share", tableName: "MindMaps", comment: "Shares the learner's map")
    } icon: {
      Image(systemName: "square.and.arrow.up")
    }
  }
}

private struct ZoomedPicture: Identifiable {
  let url: URL
  let title: String

  var id: URL { url }
}

/// Keeps a public map in the learner's maps, or takes it out; a visitor has no maps to keep it in.
private struct PublicMapSaveButton: View {
  @Environment(OwnMindMapsStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var saving = VisitRequest<Bool>()

  let slug: String

  var body: some View {
    let own = store.own(slug: slug)

    if session.authenticatedSession != nil {
      BusyButton(isBusy: saving.isRunning) {
        toggle(own: own)
      } label: {
        Label {
          own == nil
            ? Text(
              "Save", tableName: "MindMaps", comment: "Keeps a public map in the learner's maps")
            : Text(
              "Remove from my maps", tableName: "MindMaps",
              comment: "Takes a saved public map out of the learner's maps")
        } icon: {
          Image(systemName: own == nil ? "bookmark" : "bookmark.fill")
        }
      }
      .onDisappear { saving.leave() }
    }
  }

  private func toggle(own: OwnMindMap?) {
    saving.run { [store, slug] in
      if let own {
        await store.delete(id: own.id)
      } else {
        await store.save(slug: slug)
      }
    }
  }
}

extension LoadState {
  /// The same state with its value made into another.
  func map<Other: Equatable & Sendable>(_ transform: (Value) -> Other) -> LoadState<Other> {
    switch self {
    case .idle: .idle
    case .loading: .loading
    case .loaded(let value): .loaded(transform(value))
    case .empty: .empty
    case .failed(let error): .failed(error)
    }
  }
}
