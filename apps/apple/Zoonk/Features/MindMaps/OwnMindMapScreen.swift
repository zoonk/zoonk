import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// A map the learner asked for, at its one address: while it's read and drawn, the three-part
/// meter, the picture's square held from the first frame and the outline as soon as it's written;
/// then the map, with Share, Download and Delete. A request that made no map says why here too.
struct OwnMindMapScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.imageLoader) private var images
  @Environment(OwnMindMapsStore.self) private var store
  @Environment(SessionStore.self) private var session

  let id: String

  @State private var picture = MindMapPictureLoad()
  @State private var zoomed = false
  @State private var showsText = false
  @State private var sharing = VisitRequest<MindMapShare>()
  @State private var shareSheet: MindMapShareSheet.Shown?
  @State private var deleting = VisitRequest<Bool>()
  @State private var confirmsDelete = false

  var body: some View {
    let map = store.map(id: id)
    let value = map.value

    NavigationStack {
      content(map)
        .loads(map, refreshable: false)
        // Read every few seconds while it's read or drawn, until it's done or the screen goes.
        .task(id: value?.status.isOnItsWay == true) {
          if value?.status.isOnItsWay == true {
            await store.follow(id: id)
          }
        }
        .task(id: value?.image?.url) {
          await picture.load(
            value?.image.flatMap { URL(string: $0.url) }, with: images,
            token: session.authenticatedSession?.bearerToken)
        }
        .taskTitle(Text(value.map(\.shownTitle) ?? ""))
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
        .taskAction(isShown: value?.status == .ready) {
          if let value {
            shareButton(value)
          }
        }
        .taskOptions(
          isShown: value.map { $0.status == .ready || $0.status == .drawing } ?? false,
          label: Text("Map options", tableName: "MindMaps", comment: "The learner's map's menu")
        ) {
          if let value {
            options(value)
          }
        }
        .confirmationDialog(
          Text("Delete this map?", tableName: "MindMaps", comment: "Asks before deleting a map"),
          isPresented: $confirmsDelete, titleVisibility: .visible
        ) {
          Button(role: .destructive) {
            delete()
          } label: {
            Text("Delete", tableName: "MindMaps", comment: "Deletes the learner's map")
          }
        } message: {
          if value?.isPrivate == true {
            Text(
              "Its link stops working. Your file stays in your library.", tableName: "MindMaps",
              comment: "Before deleting a private map: what happens to its link and its material")
          }
        }
    }
    .fullScreenCover(isPresented: $zoomed) {
      if let image = picture.image, let value {
        MindMapPictureZoom(image: image, title: value.shownTitle)
          .zoonkStyles()
      }
    }
    .sheet(item: $shareSheet) { shown in
      MindMapShareSheet(shown: shown, mapId: id)
        .zoonkSheet()
    }
    .onDisappear {
      sharing.leave()
      deleting.leave()
    }
  }

  @ViewBuilder
  private func content(_ map: Resource<OwnMindMap>) -> some View {
    switch map.state {
    case .loaded(let value):
      switch value.status {
      case .reading, .drawing, .ready:
        mapColumn(value)
      case .notDrawn:
        MindMapNotDrawn(map: value)
      case .refused:
        MindMapRefused()
      case .failed:
        MindMapFailed(id: id)
      }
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
        Task { await map.refresh() }
      }
    case .idle, .loading:
      ProgressView()
    }
  }

  /// The wait and the map are one column: the meter while it's on its way, the picture's slot, then
  /// the outline. "As text" leaves the outline alone on the page.
  private func mapColumn(_ map: OwnMindMap) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        if map.isPrivate {
          Label {
            Text(
              "Only you can see this map", tableName: "MindMaps",
              comment: "Beside a lock on a map made from the learner's own material or words")
          } icon: {
            Image(systemName: "lock.fill")
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }

        if let stage = map.stage {
          MindMapWaitMeter(stage: stage)
        }

        if !(showsText && map.outline != nil) {
          pictureSlot(map)
        }

        if map.status == .ready, map.image == nil, map.outline != nil {
          Text(
            "Its picture had mistakes, so here's the mind map as text.", tableName: "MindMaps"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }

        if let outline = map.outline {
          MindMapOutlineView(outline: outline)
        }
      }
      .taskColumn(alignment: .leading)
    }
    .announcesStatus(map.stage.map { String(localized: $0.name) })
    .bottomBar(note: guestNote) {
      if map.status == .ready {
        buildPlan(map)
      }
    }
  }

  /// The picture's square from the first frame, so nothing moves when it lands; tapping it zooms.
  private func pictureSlot(_ map: OwnMindMap) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
    let ratio = map.image.map { CGFloat($0.width) / CGFloat(max(1, $0.height)) } ?? 1

    return Button {
      zoomed = true
    } label: {
      ZStack {
        shape.fill(.muted)

        if let image = picture.image, map.image != nil {
          Image(uiImage: image)
            .resizable()
            .scaledToFit()
        } else if map.image == nil {
          KindMark(kind: .mindMap)
            .foregroundStyle(.mutedForeground)
        }
      }
      .aspectRatio(ratio, contentMode: .fit)
      .clipShape(shape)
      .overlay(shape.strokeBorder(.border))
      .frame(maxWidth: 560)
      .frame(maxWidth: .infinity)
    }
    .buttonStyle(.plain)
    .disabled(picture.image == nil || map.image == nil)
    .accessibilityLabel(
      Text("Mind map of \(map.shownTitle)", tableName: "MindMaps")
    )
    .accessibilityHint(
      Text(
        "Opens the picture to zoom in.", tableName: "MindMaps",
        comment: "What tapping a map's picture in the reader does"))
  }

  /// Main's way on from a map: the goal box with what it's about, to learn it in lessons.
  private func buildPlan(_ map: OwnMindMap) -> some View {
    Button {
      router.open(
        .startGoal(
          goal: String(
            localized: "understand \(map.shownTitle)", table: "MindMaps",
            comment:
              "Fills the goal box after “I want to” from a finished mind map; {title} is the map's title"
          )))
    } label: {
      Text(
        "Build my plan", tableName: "MindMaps",
        comment: "Opens the goal box to plan lessons on the mind map's topic")
    }
    .buttonStyle(.mainAction)
  }

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner

  /// A guest's map is kept with their account once they make one.
  private var guestNote: BarNote? {
    guard learner.summary.value?.identity.isAnonymous == true else {
      return nil
    }

    return BarNote(
      LocalizedStringResource(
        "Create a free account to keep this map.", table: "MindMaps",
        comment: "Under a guest's finished mind map"),
      tone: .status,
      action: .init(
        label: Text(
          "Create a free account", tableName: "MindMaps",
          comment: "Opens sign-up from a mind map's ask for an account")
      ) {
        router.present(.signIn)
      })
  }

  /// A public map shares its page at once; a private one opens the sheet that says who can see it.
  @ViewBuilder
  private func shareButton(_ map: OwnMindMap) -> some View {
    if let slug = map.slug, !map.isPrivate {
      ShareLink(item: MindMapLinks.publicMap(slug: slug)) {
        shareLabel
      }
    } else {
      BusyButton(isBusy: sharing.isRunning) {
        share(map)
      } label: {
        shareLabel
      }
    }
  }

  private var shareLabel: some View {
    Label {
      Text("Share", tableName: "MindMaps", comment: "Shares the learner's map")
    } icon: {
      Image(systemName: "square.and.arrow.up")
    }
  }

  @ViewBuilder
  private func options(_ map: OwnMindMap) -> some View {
    if let image = picture.image {
      ShareLink(
        item: MindMapPNG(image: image, title: map.shownTitle),
        preview: SharePreview(map.shownTitle, image: Image(uiImage: image))
      ) {
        Label {
          Text(
            "Download", tableName: "MindMaps",
            comment: "Saves the map's picture as a PNG file or to Photos")
        } icon: {
          Image(systemName: "arrow.down.to.line")
        }
      }
    }

    if map.outline != nil, map.image != nil {
      Button {
        showsText.toggle()
      } label: {
        Label {
          Text("As text", tableName: "MindMaps")
        } icon: {
          Image(systemName: showsText ? "checkmark" : "text.alignleft")
        }
      }
    }

    Button(role: .destructive) {
      confirmsDelete = true
    } label: {
      Label {
        Text("Delete", tableName: "MindMaps", comment: "Deletes the learner's map")
      } icon: {
        Image(systemName: "trash")
      }
    }
  }

  private func share(_ map: OwnMindMap) {
    let thumbnail = map.image?.thumbnailUrl.flatMap(URL.init(string:))

    if let code = map.shareCode {
      shareSheet = .init(code: code, thumbnail: thumbnail)
      return
    }

    sharing.run { [store, id] in
      await store.share(id: id)
    } then: { share in
      if let code = share?.shareCode {
        shareSheet = .init(code: code, thumbnail: thumbnail)
      }
    }
  }

  private func delete() {
    deleting.run { [store, id] in
      await store.delete(id: id)
    } then: { deleted in
      if deleted == true {
        dismiss()
      }
    }
  }
}

extension OwnMindMap {
  /// Its title once read; until then the learner's own words.
  var shownTitle: String {
    title ?? words
      ?? String(
        localized: "Your mind map", table: "MindMaps",
        comment: "A map's title before its request is read")
  }
}

extension OwnMindMap.Stage {
  /// Each part of the meter, as it names what's happening.
  var name: LocalizedStringResource {
    switch self {
    case .reading:
      LocalizedStringResource(
        "Understanding", table: "MindMaps",
        comment: "Meter step while making a mind map: what the learner asked for is being read")
    case .writing:
      LocalizedStringResource(
        "Outlining", table: "MindMaps",
        comment: "Meter step while making a mind map: its outline is being written")
    case .drawing:
      LocalizedStringResource(
        "Drawing", table: "MindMaps",
        comment: "Meter step while making a mind map: its picture is being drawn")
    }
  }
}

/// Main's three-part wait: Reading, Writing, Drawing, each part filled once it's done and the
/// current one pale, with no time said.
struct MindMapWaitMeter: View {
  let stage: OwnMindMap.Stage

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      MeterParts(
        parts: OwnMindMap.Stage.allCases.map { part in
          MeterParts.Part(
            fill: part.rawValue < stage.rawValue
              ? .color(.success)
              : part == stage ? .color(Color.success.opacity(0.4)) : .track)
        },
        height: 4, gap: 3
      )
      .frame(height: 4)

      HStack(spacing: 3) {
        ForEach(OwnMindMap.Stage.allCases, id: \.self) { part in
          Text(part.name)
            .typeStyle(.note.weight(part == stage ? .medium : .regular))
            .foregroundStyle(part == stage ? Color(.foreground) : .mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "Making your mind map", tableName: "MindMaps",
        comment: "VoiceOver: the meter while a mind map is read, written and drawn")
    )
    .accessibilityValue(Text(stage.name))
  }
}

/// The map's picture, loaded once for the page, its zoom and its download.
@MainActor
@Observable
final class MindMapPictureLoad {
  private(set) var image: UIImage?
  @ObservationIgnored private var url: URL?

  /// A private map's picture is read from the API's files with the learner's session.
  func load(_ url: URL?, with images: ImageLoader?, token: String?) async {
    guard let url, let images, url != self.url || image == nil else {
      return
    }

    self.url = url

    if let loaded = await images.image(for: url, token: token), !Task.isCancelled {
      image = loaded
    }
  }
}

/// The map's picture as a PNG file, encoded only when it's saved or sent.
struct MindMapPNG: Transferable {
  let image: UIImage
  let title: String

  static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(exportedContentType: .png) { png in
      guard let data = png.image.pngData() else {
        throw CocoaError(.fileWriteUnknown)
      }

      return data
    }
    .suggestedFileName { $0.title }
  }
}

/// The picture full screen, to zoom in.
struct MindMapPictureZoom: View {
  @Environment(\.dismiss) private var dismiss

  let image: UIImage
  let title: String

  var body: some View {
    NavigationStack {
      ZoomableImage(
        image: image, showsControls: true,
        imageLabel: Text("Mind map of \(title)", tableName: "MindMaps")
      )
      .taskTitle(Text(title))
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
  }
}

/// "We haven't drawn this one yet": the words kept, the closest public maps first, free to open,
/// then the account or plan that makes more.
private struct MindMapNotDrawn: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner

  let map: OwnMindMap

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          Text(
            "We haven't drawn this one yet", tableName: "MindMaps",
            comment: "Title when the learner's maps are used up and no map like theirs exists yet"
          )
          .typeStyle(.screenTitle)
          .accessibilityAddTraits(.isHeader)

          if let words = map.words {
            Text(verbatim: "“\(words)”")
              .foregroundStyle(.mutedForeground)
          }
        }
        .listRowSeparator(.hidden)
      }

      if !map.nearMatches.isEmpty {
        Section {
          ForEach(map.nearMatches, id: \.slug) { near in
            Button {
              router.open(.publicMindMap(slug: near.slug))
            } label: {
              ListRow(Text(near.title)) {
                if let thumbnail = near.thumbnailUrl.flatMap(URL.init(string:)) {
                  MindMapSlot(picture: thumbnail)
                } else {
                  MindMapSlot(.filled) { KindMark(kind: .mindMap) }
                }
              } trailing: {
                EmptyView()
              }
              .disclosureChevron()
            }
          }
        } header: {
          SectionTitle(
            Text(
              "Maps close to it", tableName: "MindMaps",
              comment: "Heading over public maps close to one not drawn, free to open"))
        }
      }

      Section {
        ask
      }
    }
  }

  @ViewBuilder
  private var ask: some View {
    let summary = learner.summary.value

    if summary?.identity.isAnonymous == true {
      VStack(alignment: .leading, spacing: 12) {
        GateWords(
          title: Text(
            "Create a free account", tableName: "MindMaps",
            comment: "Opens sign-up from a mind map's ask for an account"),
          line: Text(
            "An account lets you make more maps.", tableName: "MindMaps",
            comment: "Why a guest would make an account, when a map wasn't drawn"))

        Button {
          router.present(.signIn)
        } label: {
          Text(
            "Create a free account", tableName: "MindMaps",
            comment: "Opens sign-up from a mind map's ask for an account")
        }
        .buttonStyle(.outline)
      }
    } else if summary?.tier != .plus {
      SubscribeGate(
        title: Text(
          "Make more maps with Plus", tableName: "MindMaps",
          comment: "Title over Subscribe when a free learner's map wasn't drawn"),
        line: nil
      ) {
        EmptyView()
      }
    }
  }
}

/// Words that can't become a map: one line, and a way to try others.
private struct MindMapRefused: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    StateMessage {
      Label {
        Text(
          "We can't make a map of that.", tableName: "MindMaps",
          comment: "Title when the learner's words can't become a mind map")
      } icon: {
        KindMark(kind: .mindMap)
      }
    } description: {
      Text(
        "Try another topic.", tableName: "MindMaps",
        comment: "Under a refused mind map: what to do")
    } actions: {
      Button {
        router.dismissTask()
        router.present(.mindMapMaker)
      } label: {
        Text("New map", tableName: "MindMaps", comment: "Opens the box that makes a mind map")
      }
      .buttonStyle(.mainAction)
    }
    .lonePage()
  }
}

/// A run that failed: asked again as it was, free, when this app asked for it; otherwise a new map.
private struct MindMapFailed: View {
  @Environment(AppRouter.self) private var router
  @Environment(OwnMindMapsStore.self) private var store
  @State private var asking = VisitRequest<String>()

  let id: String

  var body: some View {
    StateMessage {
      Label {
        Text(
          "We couldn't make this map.", tableName: "MindMaps",
          comment: "Title when making a mind map failed")
      } icon: {
        KindMark(kind: .mindMap)
      }
    } description: {
      if store.canAskAgain(id: id) {
        Text(
          "Try again in a moment.", tableName: "MindMaps",
          comment: "Under a mind map that failed to be made")
      } else {
        Text(
          "Make a new map to try again.", tableName: "MindMaps",
          comment: "Under a mind map that failed, opened where it can't be asked again as it was")
      }
    } actions: {
      if store.canAskAgain(id: id) {
        BusyButton(isBusy: asking.isRunning) {
          askAgain()
        } label: {
          Text("Try again", tableName: "MindMaps", comment: "Asks for a failed mind map again")
        }
        .buttonStyle(.mainAction)
      } else {
        Button {
          router.dismissTask()
          router.present(.mindMapMaker)
        } label: {
          Text("New map", tableName: "MindMaps", comment: "Opens the box that makes a mind map")
        }
        .buttonStyle(.mainAction)
      }
    }
    .lonePage()
    .onDisappear { asking.leave() }
  }

  private func askAgain() {
    asking.run { [store, id] in
      if case .done(.made(let map)) = await store.askAgain(id: id) { map.id } else { nil }
    } then: { madeId in
      if let madeId {
        router.dismissTask()
        router.open(.ownMindMap(id: madeId))
      }
    }
  }
}
