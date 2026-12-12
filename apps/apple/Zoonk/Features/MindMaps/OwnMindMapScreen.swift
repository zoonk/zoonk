import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// A map the learner asked for, at its one address: while it's read and drawn, the three-part
/// meter, the picture's square held from the first frame and the outline as soon as it's written;
/// then the map with Download, Share and As text under it, and the goal box to learn it. A request
/// that made no map says why in one line and keeps its words in the maker's box.
struct OwnMindMapScreen: View {
  @State var id: String

  var body: some View {
    OwnMindMapPage(id: id) { id = $0 }
      .id(id)
  }
}

private struct OwnMindMapPage: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.imageLoader) private var images
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(OwnMindMapsStore.self) private var store
  @Environment(SessionStore.self) private var session

  let id: String
  let open: (String) -> Void

  @State private var picture = MindMapPictureLoad()
  @State private var zoomed = false
  @State private var showsText = false
  @State private var sharing = VisitRequest<Bool>()
  @State private var stopping = VisitRequest<Bool>()
  @State private var shareSheet: MindMapShareSheet.Shown?
  @State private var deleting = VisitRequest<Bool>()
  @State private var confirmsDelete = false
  /// The maker's box on a map that wasn't made, holding the words that asked for it.
  @State private var maker = MindMapMaker()
  /// The goal box under the finished map.
  @State private var goal = SentGoal(words: "")
  /// The state whose words the boxes were last filled for, so a resize never fills them again.
  @State private var filledFor: OwnMindMap.Status?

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
        .onChange(of: value?.status, initial: true) { _, status in
          if let value, let status, status != filledFor {
            filledFor = status
            fill(for: value)
          }
        }
        .task(id: value?.image?.url) {
          await picture.load(
            value?.image.flatMap { URL(string: $0.url) }, with: images,
            token: session.authenticatedSession?.bearerToken)
        }
        // A request that made no map says why in the page, under a bar that names nothing, as main's.
        .taskTitle(
          value.flatMap { $0.makesMap ? Text($0.shownTitle) : nil } ?? Text(verbatim: ""),
          name: Text(value?.shownTitle ?? "")
        )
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
        .taskOptions(
          isShown: value.map { $0.status != .refused && $0.status != .notDrawn } ?? false,
          label: Text(
            "More", tableName: "MindMaps",
            comment:
              "[other-options] A menu or section of other options and links, like an app's “More” menu."
          )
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
              "Its link stops working. Files you added stay in your library.",
              tableName: "MindMaps",
              comment: "Before deleting a private map: what happens to its link and its material")
          } else {
            Text(
              "It leaves your list. Anyone can still find the map itself.", tableName: "MindMaps",
              comment: "Before deleting a public map from the learner's list")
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
      MindMapShareSheet(shown: shown, stopping: stopping) {
        stopSharing()
      }
    }
    .onDisappear {
      sharing.leave()
      stopping.leave()
      deleting.leave()
      maker.leave()
    }
  }

  @ViewBuilder
  private func content(_ map: Resource<OwnMindMap>) -> some View {
    switch map.state {
    case .loaded(let value):
      switch value.status {
      case .reading, .drawing, .ready:
        mapPage(value)
      case .notDrawn:
        MindMapNotDrawn(map: value)
      case .refused:
        MindMapStop(
          title: Text(
            "We can't make a map of that", tableName: "MindMaps",
            comment: "Title when the learner's words can't become a mind map"),
          line: Text(
            "Try another topic.", tableName: "MindMaps",
            comment: "Under a refused mind map: what to do"),
          maker: maker, open: open)
      case .failed:
        MindMapStop(
          title: Text(
            "We couldn't make this map", tableName: "MindMaps",
            comment: "Title when making a mind map failed"),
          line: Text(
            "Something went wrong on our side. Try again.", tableName: "MindMaps",
            comment: "Under a mind map that failed to be made"),
          maker: maker, open: open, retrying: value)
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

  /// A finished map's goal box says "understand" its title, or "learn about" it quoted whole when
  /// it's a question, which can't follow a verb; a map that failed keeps the words that asked for
  /// it in the maker's box.
  private func fill(for map: OwnMindMap) {
    switch map.status {
    case .ready where isQuestion(map.shownTitle):
      goal.words = String(
        localized: "learn about “\(map.shownTitle)”", table: "MindMaps",
        comment:
          "Written in the goal box under a finished mind map, after “I want to”, so the learner can build a study plan on the map's topic. {title} is the map's title, a question, quoted whole: “I want to learn about “How small is an atom?””."
      )
    case .ready:
      goal.words = String(
        localized: "understand \(inSentence(map.shownTitle))", table: "MindMaps",
        comment:
          "Written in the goal box under a finished mind map, after “I want to”, so the learner can build a study plan on the map's topic. {title} is the map's title."
      )
    case .reading, .drawing, .failed, .refused, .notDrawn:
      break
    }
  }

  /// The wait and the map are one column: the meter while it's on its way, the picture's slot, what
  /// to do with it, then the outline while it's made, when its picture failed or when asked for.
  private func mapPage(_ map: OwnMindMap) -> some View {
    let isReady = map.status == .ready

    return ZoonkList {
      Section {
        if let stage = map.stage {
          MindMapWaitMeter(stage: stage)
            .listRowSeparator(.hidden)
        }

        if !isReady || map.image != nil {
          pictureSlot(map)
            .listRowSeparator(.hidden)
        }

        if isReady {
          actions(map)
            .listRowSeparator(.hidden)

          notices
        }
      }

      if let outline = map.outline, !isReady || map.image == nil || showsText {
        Section {
          if isReady, map.image == nil {
            Text(
              "Its picture had mistakes, so here's the mind map as text.", tableName: "MindMaps"
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .listRowSeparator(.hidden)
          }

          MindMapOutlineView(outline: outline)
            .listRowSeparator(.hidden)
        }
      }

      if isReady {
        GoalStartEntry(
          part: .box, goal: $goal,
          example: LocalizedStringResource(String.LocalizationValue(map.shownTitle)))
      }
    }
    .lonePage()
    .announcesStatus(map.stage.map { String(localized: $0.name) })
  }

  /// The picture's square from the first frame, so nothing moves when it lands; tapping it zooms,
  /// which a mark in its corner says: on a phone its small print is too small to read in place.
  private func pictureSlot(_ map: OwnMindMap) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
    let image = map.image != nil ? picture.image : nil

    return Button {
      zoomed = true
    } label: {
      ZStack {
        if let image {
          Color.card
          Image(uiImage: image)
            .resizable()
            .scaledToFill()
        } else {
          MediaPendingFill()
        }
      }
      .aspectRatio(1, contentMode: .fit)
      .clipShape(shape)
      .overlay(shape.strokeBorder(.border))
      .overlay(alignment: .bottomTrailing) {
        if image != nil {
          OpensFullSizeMark()
            .padding(12)
        }
      }
      .frame(maxWidth: 560)
      .frame(maxWidth: .infinity)
    }
    .buttonStyle(.plain)
    .disabled(image == nil)
    .accessibilityLabel(Text("Open \(map.shownTitle)", tableName: "MindMaps"))
    .accessibilityHint(
      Text(
        "Opens the picture to zoom in.", tableName: "MindMaps",
        comment: "What tapping a map's picture in the reader does"))
  }

  /// Main's actions under a finished map: on a phone Download takes the first row and the other
  /// two share the second; where there's room, one row; at the largest text sizes, a row each.
  private func actions(_ map: OwnMindMap) -> some View {
    Group {
      if dynamicTypeSize.isAccessibilitySize {
        VStack(spacing: 8) {
          download(map)
          share(map)
          asText(map)
        }
      } else {
        ViewThatFits(in: .horizontal) {
          HStack(spacing: 8) {
            download(map)
            share(map)
            asText(map)
          }
          .fixedSize()
          .frame(maxWidth: .infinity, alignment: .leading)

          VStack(spacing: 8) {
            download(map)
              .frame(maxWidth: .infinity)
            HStack(spacing: 8) {
              share(map)
                .frame(maxWidth: .infinity)
              asText(map)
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
  private func download(_ map: OwnMindMap) -> some View {
    let label = Label {
      Text(
        "Download as PNG", tableName: "MindMaps",
        comment: "A button that downloads a mind map's picture as a PNG file.")
    } icon: {
      Image(systemName: "arrow.down.to.line")
    }

    if let image = picture.image {
      ShareLink(
        item: MindMapPNG(image: image, title: map.shownTitle),
        preview: SharePreview(map.shownTitle, image: Image(uiImage: image))
      ) {
        label.frame(maxWidth: .infinity)
      }
    } else if map.image != nil {
      // Held while the picture loads, so the row doesn't move when it's there.
      Button {
      } label: {
        label.frame(maxWidth: .infinity)
      }
      .disabled(true)
    }
  }

  /// A public map shares its page at once; a private one opens the sheet that says who can see it.
  @ViewBuilder
  private func share(_ map: OwnMindMap) -> some View {
    let label = Label {
      Text("Share", tableName: "MindMaps", comment: "Shares the learner's map")
    } icon: {
      Image(systemName: "square.and.arrow.up")
    }

    if let slug = map.slug, !map.isPrivate {
      ShareLink(item: MindMapLinks.publicMap(slug: slug)) {
        label.frame(maxWidth: .infinity)
      }
    } else {
      BusyButton(isBusy: sharing.isRunning) {
        startSharing(map)
      } label: {
        label.frame(maxWidth: .infinity)
      }
    }
  }

  @ViewBuilder
  private func asText(_ map: OwnMindMap) -> some View {
    if map.outline != nil, map.image != nil {
      Button {
        showsText.toggle()
      } label: {
        Label {
          Text(
            "Read as text", tableName: "MindMaps",
            comment:
              "A button under a mind map's picture that shows the map's words written out below it, to read; pressed again, it hides them."
          )
        } icon: {
          Image(systemName: showsText ? "checkmark" : "text.alignleft")
        }
        .frame(maxWidth: .infinity)
      }
      .accessibilityAddTraits(showsText ? .isSelected : [])
    }
  }

  /// What a tap on the map's actions ended in, and a guest's way to keep the map.
  @ViewBuilder
  private var notices: some View {
    if sharing.outcome == false {
      FailureLine(
        message: LocalizedStringResource(
          "We couldn't share this map. Try again.", table: "MindMaps",
          comment: "Making a private map's link failed")
      )
      .listRowSeparator(.hidden)
    }

    if stopping.outcome == true, shareSheet == nil {
      Text(
        "The link no longer opens this map.", tableName: "MindMaps",
        comment: "A private map's link was turned off"
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .listRowSeparator(.hidden)
    }

    if stopping.outcome == false, shareSheet == nil {
      FailureLine(message: MindMapShareSheet.stopFailed)
        .listRowSeparator(.hidden)
    }

    if deleting.outcome == false {
      FailureLine(
        message: LocalizedStringResource(
          "We couldn't delete this map. Try again.", table: "MindMaps",
          comment: "Deleting the learner's map failed")
      )
      .listRowSeparator(.hidden)
    }

    if isGuest {
      SentenceWithAction(
        AttributedString(
          localized: LocalizedStringResource(
            "to keep it.", table: "MindMaps",
            comment:
              "After the link “Create a free account”, under a mind map a visitor made without one."
          )),
        action: String(localized: MindMapMakeFailureLine.createAccount), leads: true
      ) {
        router.present(.signIn)
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .listRowSeparator(.hidden)
    }
  }

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner

  private var isGuest: Bool {
    learner.summary.value?.identity.isAnonymous == true
  }

  @ViewBuilder
  private func options(_ map: OwnMindMap) -> some View {
    if map.shareCode != nil {
      Button {
        stopSharing()
      } label: {
        Label {
          Text(
            "Stop sharing", tableName: "MindMaps",
            comment: "Stops a private map's link from opening")
        } icon: {
          Image(systemName: "link.badge.minus")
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

  private func startSharing(_ map: OwnMindMap) {
    let shown = { (code: String) in
      MindMapShareSheet.Shown(
        code: code, title: map.shownTitle,
        thumbnail: map.image?.thumbnailUrl.flatMap(URL.init(string:)))
    }

    if let code = map.shareCode {
      shareSheet = shown(code)
      return
    }

    sharing.run { [store, id] in
      await store.share(id: id)?.shareCode != nil
    } then: { _ in
      if let code = store.map(id: id).value?.shareCode {
        shareSheet = shown(code)
      }
    }
  }

  private func stopSharing() {
    stopping.run { [store, id] in
      await store.stopSharing(id: id)
    } then: { stopped in
      if stopped == true {
        shareSheet = nil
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

/// Main's `isQuestion`: a title asked as a question, in any script's question mark.
func isQuestion(_ title: String) -> Bool {
  title.contains { $0 == "?" || $0 == "？" || $0 == "¿" }
}

/// A title read mid-sentence: no closing mark, and its first capital lowered unless it starts a
/// name like "DNA", or German, which capitalizes every noun. Main's `inSentence`.
func inSentence(_ title: String) -> String {
  let words = title.replacing(/[.?!]+$/, with: "")
  let language = Locale.appLanguage.language.languageCode?.identifier
  guard language != "de", let first = words.first, first.isUppercase,
    words.dropFirst().first?.isLowercase == true
  else {
    return words
  }

  return first.lowercased() + words.dropFirst()
}

extension OwnMindMap {
  /// Its title once read; until then the learner's own words.
  /// On its way or ready: a map the page shows, rather than why there's none.
  var makesMap: Bool {
    status == .ready || status.isOnItsWay
  }

  var shownTitle: String {
    title ?? outline?.title ?? words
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

/// Main's three-part wait: Understanding, Outlining, Drawing, each part filled once it's done and
/// the current one pale, with no time said.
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

/// Main's corner mark on a map's picture: it opens full size.
struct OpensFullSizeMark: View {
  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    Image(systemName: "arrow.down.left.and.arrow.up.right")
      .font(.system(size: 14, weight: .medium))
      .foregroundStyle(Color(.foreground))
      .frame(width: 32, height: 32)
      .background(Color(.background).opacity(0.9), in: shape)
      .overlay(shape.strokeBorder(.border))
      .accessibilityHidden(true)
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

/// "We haven't drawn this one yet": the learner's maps are used up and no map like theirs exists,
/// so the gate says so with its one way on, and the closest maps are there to open meanwhile.
/// Nothing offers to make it until the gate lifts.
private struct MindMapNotDrawn: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner

  let map: OwnMindMap

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          Text(
            "We haven't drawn this one yet", tableName: "MindMaps",
            comment: "Title when the learner's maps are used up and no map like theirs exists yet"
          ))

        gate
          .listRowSeparator(.hidden)
      }

      if !map.nearMatches.isEmpty {
        Section {
          NearMindMaps(maps: map.nearMatches) { slug in
            router.open(.publicMindMap(slug: slug))
          }
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        } header: {
          SectionTitle(
            Text(
              "Maps you can open now", tableName: "MindMaps",
              comment:
                "Heading over maps already made on topics close to what the learner asked for, which they can open now while theirs can't be made."
            ))
        }
      }
    }
    .lonePage()
  }

  /// Main's sign-up gate for a guest, and the subscription gate for anyone else.
  @ViewBuilder
  private var gate: some View {
    if learner.summary.value?.identity.isAnonymous == true {
      CreateAccountGate(
        line: Text(
          "You've made all the maps you can without an account.", tableName: "MindMaps",
          comment:
            "Under “We haven't drawn this one yet”, when a visitor without an account has made all the mind maps they can."
        ))
    } else {
      SubscribeGate(
        title: nil,
        line: Text(
          "You've used your mind maps. Subscribe to make this one now.", tableName: "MindMaps",
          comment:
            "Under “We haven't drawn this one yet”, when the learner has used their mind maps; the Subscribe button follows."
        ))
    }
  }
}

/// Main's closest public maps, two to a row and three with room, each its picture over its title.
private struct NearMindMaps: View {
  @Environment(\.horizontalSizeClass) private var sizeClass

  let maps: [OwnMindMap.NearMatch]
  let open: (String) -> Void

  var body: some View {
    let columns = Array(
      repeating: GridItem(.flexible(), spacing: 12, alignment: .top),
      count: sizeClass == .regular ? 3 : 2)

    LazyVGrid(columns: columns, alignment: .leading, spacing: 12) {
      ForEach(maps, id: \.slug) { near in
        Button {
          open(near.slug)
        } label: {
          VStack(alignment: .leading, spacing: 8) {
            tile(near.thumbnailUrl.flatMap(URL.init(string:)))
            Text(near.title)
              .typeStyle(.body.weight(.medium))
              .foregroundStyle(.foreground)
              .multilineTextAlignment(.leading)
          }
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
    }
  }

  private func tile(_ picture: URL?) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    return Color.muted
      .aspectRatio(1, contentMode: .fit)
      .overlay {
        if let picture {
          MindMapPicture(url: picture, maxPixelSize: 512)
        }
      }
      .clipShape(shape)
      .overlay {
        if picture != nil {
          shape.strokeBorder(.border)
        }
      }
      .accessibilityHidden(true)
  }
}

/// A request that made no map: one line on why, then the maker's box to ask again, or for a
/// failed map, Try again, which sends the learner's own request again, its files included. A file
/// gone from their library leaves the box, its words in it, to add the file again.
private struct MindMapStop: View {
  @Environment(OwnMindMapsStore.self) private var store

  let title: Text
  let line: Text
  let maker: MindMapMaker
  let open: (String) -> Void
  /// The failed map Try again sends again.
  var retrying: OwnMindMap? = nil

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(title, supporting: line)
      }

      if let retrying, maker.missingMaterial != retrying.id {
        Section {
          BusyButton(isBusy: maker.isRetrying) {
            maker.retry(retrying, with: store, then: open)
          } label: {
            Text("Try again", tableName: "MindMaps", comment: "Retries")
          }
          .buttonStyle(.mainAction)
          .controlSize(.large)
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        }

        if let failure = maker.failure {
          Section {
            MindMapMakeFailureLine(failure: failure)
          }
        }
      } else {
        if retrying != nil {
          Section {
            Text(
              "The file this map came from isn't in your library anymore. Add it again to make the map.",
              tableName: "MindMaps",
              comment:
                "Over the mind map maker box, after Try again on a failed map: a file the map was made from was deleted from the learner's library. The box holds the map's words."
            )
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listRowBackground(Color.clear)
          }
        }

        MindMapMakerBox(maker: maker, onMade: open)
      }
    }
    .lonePage()
  }
}
