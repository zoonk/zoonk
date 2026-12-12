import SwiftUI

/// A map opened from a link, without a goal: a public map's page or a private map someone shared,
/// as main's `PublicMapView`. Anyone keeps a public one in their maps.
struct LinkedMindMapScreen: View {
  enum Link: Hashable {
    case page(slug: String)
    case shared(code: String)
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(OwnMindMapsStore.self) private var store

  let link: Link

  @State private var zoomed: ZoomedPicture?

  var body: some View {
    NavigationStack {
      Group {
        switch link {
        case .page(let slug):
          let map = store.publicMap(slug: slug)

          page(
            map.state.map { MindMapContent(title: $0.title, outline: $0.outline, image: $0.image) },
            link: MindMapLinks.publicMap(slug: slug), saves: slug
          )
          // Whether the learner keeps this one, asked for this map alone.
          .loads(map, store.librarySave(slug: slug), refreshable: false)
        case .shared(let code):
          let map = store.sharedMap(code: code)

          page(
            map.state.map { shared(code: code, map: $0) }, link: MindMapLinks.sharedMap(code: code),
            saves: nil
          )
          .loads(map, refreshable: false)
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
        ZoomableRemoteImage(picture: zoomed.picture, title: zoomed.title)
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
  private func page(_ state: LoadState<MindMapContent>, link: URL, saves slug: String?)
    -> some View
  {
    switch state {
    case .loaded(let content):
      LinkedMapPage(content: content, link: link, slug: slug) { source in
        zoomed = ZoomedPicture(picture: source, title: content.title)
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
}

/// Main's `PublicMapView`: the map's picture (once it passed its check), which opens to zoom, what to
/// do with it, the map as text, and the box to make one of the reader's own. A public map still
/// being drawn reads as its words until its picture is there.
private struct LinkedMapPage: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(AppRouter.self) private var router
  var picture = MindMapPictureLoad()
  @State private var maker = MindMapMaker()

  let content: MindMapContent
  let link: URL
  /// A public map's slug, which the reader can keep; nil for a private map shared by its link.
  let slug: String?
  let zoom: (MindMapContent.Picture) -> Void

  var body: some View {
    ZoonkList {
      Section {
        if let source = content.picture {
          pictureButton(source)
            .listRowSeparator(.hidden)
        }

        actions
          .listRowSeparator(.hidden)
      }

      if let outline = content.outline {
        Section {
          MindMapOutlineView(outline: outline)
            .listRowSeparator(.hidden)
        }
      }

      Section {
        MindMapMakerBox(maker: maker) { id in
          router.dismissTask()
          router.open(.ownMindMap(id: id))
        }
      } header: {
        SectionTitle(
          Text(
            "Make your own", tableName: "MindMaps",
            comment:
              "A section under a mind map anyone can open: the box to make a map of one's own."
          ), role: .section)
      }
    }
    .task(id: picture.key(content.picture?.url)) {
      await picture.load(content.picture?.url)
    }
  }

  private func pictureButton(_ source: MindMapContent.Picture) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    return Button {
      zoom(source)
    } label: {
      MindMapBitmap(image: picture.original(source.url) ?? picture.preview(source.thumbnail))
        .aspectRatio(1, contentMode: .fit)
        .clipShape(shape)
        .overlay(shape.strokeBorder(.border))
        .overlay(alignment: .bottomTrailing) {
          OpensFullSizeMark()
            .padding(12)
        }
        .frame(maxWidth: 560)
        .frame(maxWidth: .infinity)
    }
    .buttonStyle(.plain)
    .accessibilityLabel(Text("Open \(content.title)", tableName: "MindMaps"))
    .accessibilityHint(
      Text(
        "Opens the picture to zoom in.", tableName: "MindMaps",
        comment: "What tapping a map's picture in the reader does"))
  }

  /// Main's actions under the map: on a phone Download takes the first row and the other two share
  /// the second; where there's room, one row; at the largest text sizes, a row each.
  private var actions: some View {
    Group {
      if dynamicTypeSize.isAccessibilitySize {
        VStack(spacing: 8) {
          download
          share
          save
        }
      } else {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 8) {
            download
            share
            save
          }
          .fixedSize()
          .frame(maxWidth: .infinity, alignment: .leading)

          VStack(spacing: 8) {
            download
              .frame(maxWidth: .infinity)
            HStack(spacing: 8) {
              share
                .frame(maxWidth: .infinity)
              save
                .frame(maxWidth: .infinity)
            }
          }
        }
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)
  }

  @ViewBuilder
  private var download: some View {
    let label = Label {
      Text(
        "Download as PNG", tableName: "MindMaps",
        comment: "A button that downloads a mind map's picture as a PNG file.")
    } icon: {
      Image(systemName: "arrow.down.to.line")
    }

    if let image = picture.original(content.picture?.url) {
      ShareLink(
        item: MindMapPNG(image: image, title: content.title),
        preview: SharePreview(content.title, image: Image(uiImage: image))
      ) {
        label.frame(maxWidth: .infinity)
      }
    } else if content.picture != nil {
      // Held while the picture loads, so the row doesn't move when it's there.
      Button {
      } label: {
        label.frame(maxWidth: .infinity)
      }
      .disabled(true)
    }
  }

  private var share: some View {
    ShareLink(item: link) {
      Label {
        Text("Share", tableName: "MindMaps", comment: "Shares the learner's map")
      } icon: {
        Image(systemName: "square.and.arrow.up")
      }
      .frame(maxWidth: .infinity)
    }
  }

  @ViewBuilder
  private var save: some View {
    if let slug {
      PublicMapSaveButton(slug: slug)
    }
  }
}

private struct ZoomedPicture: Identifiable {
  let picture: MindMapContent.Picture
  let title: String

  var id: URL { picture.url }
}

/// Keeps a public map in the learner's maps, or takes it out, under the Save and Saved every saved
/// map wears; a visitor's tap makes them a guest first, whose maps move to their account.
private struct PublicMapSaveButton: View {
  @Environment(OwnMindMapsStore.self) private var store
  @Environment(SessionStore.self) private var session
  /// What a tap ended in: true when the map wasn't saved, false when it wasn't taken out.
  @State private var saving = VisitRequest<Bool>()

  let slug: String

  var body: some View {
    let own = store.librarySave(slug: slug).value?.mindMapID

    BusyButton(isBusy: saving.isRunning) {
      toggle(own: own)
    } label: {
      Label {
        own == nil ? MindMapSaveWords.save : MindMapSaveWords.saved
      } icon: {
        Image(systemName: own == nil ? "bookmark" : "bookmark.fill")
      }
      .frame(maxWidth: .infinity)
    }
    .accessibilityAddTraits(own == nil ? [] : .isSelected)
    .alert(
      failure ?? Text(verbatim: ""),
      isPresented: Binding(
        get: { saving.outcome != nil },
        set: { isPresented in
          if !isPresented {
            saving.outcome = nil
          }
        })
    ) {}
    .reportsShownFailure(.change, when: saving.outcome != nil)
    .onDisappear { saving.leave() }
  }

  private var failure: Text? {
    saving.outcome.map { saved in
      saved
        ? Text("Couldn't save this map. Try again.", tableName: "MindMaps")
        : Text("Couldn't remove this map. Try again.", tableName: "MindMaps")
    }
  }

  private func toggle(own: String?) {
    saving.run { [store, session, slug] in
      if let own {
        return await store.delete(id: own) ? nil : false
      }

      guard await session.continueAsGuest() else {
        return true
      }

      return await store.save(slug: slug) ? nil : true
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
