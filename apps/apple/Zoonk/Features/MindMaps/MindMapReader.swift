import SwiftUI

/// Main's study reader: a goal's tab of maps one per screen, in syllabus order, from the tapped map
/// or where this device last was, in the lesson player's chrome. The deck is the one the page showed
/// when it opened; a map saved or made meanwhile, or a goal switched in another window, doesn't move
/// it. The last map's Next is Done.
struct MindMapReader: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(AppRouter.self) private var router
  @Environment(MindMapsStore.self) private var store

  let goalId: String
  let tab: GoalMindMaps.Tab
  let start: MindMapPosition?

  @State private var openedDeck: (maps: GoalMindMaps, cards: [MindMapCard])?
  @State private var current: MindMapCard?
  @State private var pageWidth: CGFloat?
  @State private var zoomed: ZoomedMap?
  /// Kept from map to map, so a learner who reads the text keeps reading it.
  @State private var shown = MindMapPage.Shown.map

  var body: some View {
    let list = store.list(goalId: goalId)

    NavigationStack {
      Group {
        if let openedDeck {
          deck(openedDeck.maps, cards: openedDeck.cards)
        } else if case .failed = list.state {
          MindMapUnreachable { Task { await list.refresh() } }
        } else {
          ProgressView()
        }
      }
      .loads(list, refreshable: false)
      .onChange(of: list.value, initial: true) { _, value in
        if openedDeck == nil, let value {
          open(value)
        }
      }
      .mindMapSaveVisit()
      .toolbarTitleDisplayMode(.inline)
      .taskClose {
        Button(role: .close, action: { dismiss() }) {
          Label {
            Text("Close", tableName: "MindMaps")
          } icon: {
            Image(systemName: "xmark")
          }
        }
        .keyboardShortcut(.cancelAction)
      }
    }
    .fullScreenCover(item: $zoomed) { map in
      MindMapZoom(map: map, goalId: goalId)
        .zoonkStyles()
    }
  }

  private func open(_ value: GoalMindMaps) {
    let cards = MindMapDeck.cards(tab: tab, maps: value)
    openedDeck = (value, cards)
    current = MindMapDeck.start(in: cards, at: start ?? store.position(goalId: goalId, tab: tab))
  }

  @ViewBuilder
  private func deck(_ maps: GoalMindMaps, cards: [MindMapCard]) -> some View {
    let index = current.flatMap { cards.firstIndex(of: $0) } ?? 0

    if cards.isEmpty {
      StateMessage {
        Label {
          Text(
            "No mind maps to study here yet.", tableName: "MindMaps",
            comment: "The reader opened on a tab without maps that open")
        } icon: {
          KindMark(kind: .mindMap)
        }
      }
      .lonePage()
      .taskTitle(Text("Mind maps", tableName: "MindMaps"))
    } else {
      let title = title(current, maps: maps)
      let save = current.flatMap { saveTarget($0, maps: maps) }
      let lessons = lessonResources(cards, around: index)

      ScrollViewReader { proxy in
        ScrollView(.horizontal) {
          LazyHStack(spacing: 0) {
            ForEach(cards, id: \.self) { card in
              page(card, maps: maps)
                .containerRelativeFrame(.horizontal)
                .onGeometryChange(for: CGFloat.self, of: \.size.width) { pageWidth = $0 }
                .accessibilityHidden(card != current)
            }
          }
          .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
        .scrollPosition(id: $current)
        .scrollIndicators(.hidden)
        .mask(alignment: .leading) { Rectangle().frame(width: pageWidth) }
        // The position alone opens the deck on its first page under a resumed map's title, and a
        // new width (rotating, resizing) leaves it between pages: both scroll to the map shown.
        .onChange(of: pageWidth) { _, _ in
          show(current, with: proxy)
        }
        .onChange(of: cards) { _, _ in show(current, with: proxy) }
        .task { show(current, with: proxy) }
      }
      // The chapter of the map shown and the next one, read ahead.
      .loads(lessons, refreshable: false)
      .onChange(of: current, initial: true) { _, card in
        if let card {
          store.remember(MindMapPosition(card), goalId: goalId, tab: tab)
        }
      }
      .onKeyPress(.rightArrow) {
        guard index < cards.count - 1 else {
          return .ignored
        }

        move(to: cards[index + 1])
        return .handled
      }
      .bottomBar {
        actionBar(cards, index: index)
      }
      .taskTitle(Text(title))
      .announcesStatus(title)
      .taskAction(isShown: save != nil) {
        if let save {
          MindMapSaveButton(target: save.target, goalId: goalId, server: save.server)
            .keyboardShortcut("s", modifiers: [])
        }
      }
      .taskOptions(
        label: Text("Screen options", tableName: "MindMaps", comment: "The reader's menu")
      ) {
        menuItems(cards)
      }
    }
  }

  private func lessonResources(_ cards: [MindMapCard], around index: Int) -> [any CachedResource] {
    var chapters: [String] = []

    for card in cards[index...] where !chapters.contains(card.chapterId) {
      if case .chapter = card {
        continue
      }

      chapters.append(card.chapterId)

      if chapters.count == 2 {
        break
      }
    }

    return chapters.map { store.lessonMaps(goalId: goalId, chapterId: $0) }
  }

  @ViewBuilder
  private func page(_ card: MindMapCard, maps: GoalMindMaps) -> some View {
    switch card {
    case .chapter(let chapterId):
      if let map = maps.chapter(chapterId) {
        MindMapPage(
          content: MindMapContent(title: map.title, outline: map.outline, image: map.image),
          shown: $shown
        ) { image in
          zoomed = ZoomedMap(
            picture: image,
            target: SaveTarget(
              key: MindMapKey(kind: .chapter, targetId: chapterId), title: map.title,
              chapterId: chapterId))
        }
      }
    case .lesson(let chapterId, let lessonId):
      let lessons = store.lessonMaps(goalId: goalId, chapterId: chapterId)

      if let lesson = lessons.value?.lessons.first(where: { $0.lessonId == lessonId }) {
        // The lesson player's map, as its last screen shows it, in the player's column.
        ScrollView {
          LessonMapView(title: lesson.title, summary: lesson.map)
            .taskColumn(alignment: .leading)
        }
        .lonePage()
      } else if lessons.value != nil || lessons.state == .empty
        || lessons.state == .failed(.notFound)
      {
        StateMessage {
          Label {
            Text(
              "This map isn't available anymore.", tableName: "MindMaps")
          } icon: {
            KindMark(kind: .mindMap)
          }
        }
        .lonePage()
      } else {
        waiting(lessons)
      }
    }
  }

  @ViewBuilder
  private func waiting(_ lessons: Resource<ChapterLessonMaps>) -> some View {
    if case .failed = lessons.state {
      MindMapUnreachable { Task { await lessons.refresh() } }
    } else {
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  @ViewBuilder
  private func menuItems(_ cards: [MindMapCard]) -> some View {
    Button {
      move(to: cards.first)
    } label: {
      Label {
        Text(
          "Start from the first map", tableName: "MindMaps")
      } icon: {
        Image(systemName: "arrow.uturn.backward")
      }
    }
    .disabled(current == cards.first)

    if let current {
      Button {
        router.open(.chapter(chapterId: current.chapterId))
      } label: {
        Label {
          Text("Open chapter", tableName: "MindMaps")
        } icon: {
          Image(systemName: "book.pages")
        }
      }

      if case .lesson(_, let lessonId) = current {
        Button {
          router.open(.lesson(lessonId: lessonId))
        } label: {
          Label {
            Text("Open lesson", tableName: "MindMaps")
          } icon: {
            Image(systemName: "play")
          }
        }
      }
    }
  }

  /// The lesson player's bar: Previous, dimmed on the first map, then Next, which is Done on the
  /// last.
  @ViewBuilder
  private func actionBar(_ cards: [MindMapCard], index: Int) -> some View {
    let isLast = index == cards.count - 1

    Group {
      StepBackButton(
        label: Text(
          "Previous", tableName: "MindMaps", comment: "Goes to the deck's previous map")
      ) {
        move(to: cards[index - 1])
      }
      .disabled(index == 0)

      if isLast {
        doneButton
      } else {
        Button {
          move(to: cards[index + 1])
        } label: {
          Text(
            "Next", tableName: "MindMaps",
            comment: "[navigation-action] Goes to the deck's next map")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  private var doneButton: some View {
    Button {
      dismiss()
    } label: {
      Text("Done", tableName: "MindMaps", comment: "[button] Closes the reader after the last map")
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private func show(_ card: MindMapCard?, with proxy: ScrollViewProxy) {
    if let card {
      proxy.scrollTo(card)
    }
  }

  private func move(to card: MindMapCard?) {
    withAnimation(reduceMotion ? nil : .snappy) {
      current = card
    }
  }

  /// What the reader saves, with what the maps read now says of it.
  private func saveTarget(_ card: MindMapCard, maps: GoalMindMaps) -> (
    target: SaveTarget, server: Bool
  )? {
    switch card {
    case .chapter(let chapterId):
      guard
        let map = store.list(goalId: goalId).value?.chapter(chapterId) ?? maps.chapter(chapterId)
      else {
        return nil
      }

      return (
        SaveTarget(
          key: MindMapKey(kind: .chapter, targetId: chapterId), title: map.title,
          chapterId: chapterId), map.saved
      )
    case .lesson(let chapterId, let lessonId):
      guard
        let lesson = store.lessonMaps(goalId: goalId, chapterId: chapterId).value?.lessons.first(
          where: { $0.lessonId == lessonId })
      else {
        return nil
      }

      return (
        SaveTarget(
          key: MindMapKey(kind: .lesson, targetId: lessonId), title: lesson.title,
          chapterId: chapterId), lesson.saved
      )
    }
  }

  /// The map's title alone: the lesson's on a lesson map, else its chapter's.
  private func title(_ card: MindMapCard?, maps: GoalMindMaps) -> String {
    guard let card else {
      return ""
    }

    if case .lesson(let chapterId, let lessonId) = card,
      let lesson = store.lessonMaps(goalId: goalId, chapterId: chapterId).value?.lessons.first(
        where: { $0.lessonId == lessonId })
    {
      return lesson.title
    }

    return maps.chapter(card.chapterId)?.title ?? ""
  }
}

/// A map's picture or its text, one at a time, as main's study screen, whichever map it is: a
/// chapter's, the learner's own or one opened from a link. The picture is as big as the page shows
/// it whole; the text reads as one column. Tapping the picture zooms it.
struct MindMapPage: View {
  enum Shown: Hashable {
    case map
    case text
  }

  let content: MindMapContent
  @Binding var shown: Shown
  let zoom: (MindMapContent.Picture) -> Void

  var body: some View {
    let source = content.picture
    let outline = content.outline

    if let outline, let source {
      ScrollView {
        switch shown {
        case .map:
          VStack(spacing: 12) {
            picture(source)
              .wholeOnPage()

            Text(
              "Tap the map to zoom in", tableName: "MindMaps"
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .accessibilityHidden(true)
          }
          .frame(maxWidth: .infinity)
          .padding(.vertical, 8)
        case .text:
          MindMapOutlineView(outline: outline, isTitled: true)
            .taskColumn(alignment: .leading)
        }
      }
      // A new view starts at its top.
      .id(shown)
      .safeAreaBar(edge: .top) {
        Picker(selection: $shown) {
          Text("Map", tableName: "MindMaps", comment: "[display-mode] Shows a map as a diagram")
            .tag(Shown.map)
          Text("Text", tableName: "MindMaps", comment: "[display-mode] Shows a map as text")
            .tag(Shown.text)
        } label: {
          Text(
            "Show the map as", tableName: "MindMaps")
        }
        .pickerStyle(.segmented)
        .fixedSize()
        .padding(.vertical, 8)
      }
      .lonePage()
    } else if let outline {
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          Text(
            "Its picture had mistakes, so here's the mind map as text.", tableName: "MindMaps"
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)

          MindMapOutlineView(outline: outline)
        }
        .taskColumn(alignment: .leading)
      }
      .lonePage()
    } else if let source {
      ScrollView {
        picture(source)
          .scenePadding()
      }
    }
  }

  private func picture(_ source: MindMapContent.Picture) -> some View {
    Button {
      zoom(source)
    } label: {
      MindMapPicture(url: source.url, thumbnail: source.thumbnail)
        .aspectRatio(source.aspectRatio, contentMode: .fit)
        .clipShape(.rect(cornerRadius: Radius.lg, style: .continuous))
        .overlay(
          RoundedRectangle(cornerRadius: Radius.lg, style: .continuous).strokeBorder(.border))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(
      Text(
        "Mind map of \(content.title)", tableName: "MindMaps")
    )
    .accessibilityHint(
      Text(
        "Opens the picture to zoom in.", tableName: "MindMaps",
        comment: "What tapping a map's picture in the reader does"))
  }
}

extension MindMapContent.Picture {
  var aspectRatio: CGFloat {
    CGFloat(width) / CGFloat(max(1, height))
  }
}

extension View {
  /// Whole on the page, under the switch over it and above its bar, with room for a line under it.
  func wholeOnPage() -> some View {
    containerRelativeFrame([.horizontal, .vertical]) { length, axis in
      length - (axis == .vertical ? 64 : 32)
    }
  }
}

private struct ZoomedMap: Identifiable {
  let picture: MindMapContent.Picture
  let target: SaveTarget

  var id: URL { picture.url }
}

/// The existing zoom viewer over the reader, which keeps the deck's swipes and keys until it
/// closes. Its bookmark sits where the reader's does.
private struct MindMapZoom: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(MindMapsStore.self) private var store

  let map: ZoomedMap
  let goalId: String

  var body: some View {
    let saved =
      map.target.chapterId.flatMap { store.list(goalId: goalId).value?.chapter($0)?.saved }
      ?? false

    NavigationStack {
      ZoomableRemoteImage(picture: map.picture, title: map.target.title)
        .taskTitle(Text(map.target.title))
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
        .taskAction {
          MindMapSaveButton(target: map.target, goalId: goalId, server: saved)
            .keyboardShortcut("s", modifiers: [])
        }
        .mindMapSaveVisit()
    }
  }
}
