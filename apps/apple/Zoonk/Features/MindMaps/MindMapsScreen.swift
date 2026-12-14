import SwiftUI

/// Main's Mind maps page: the learner's own maps under Yours, with "New map", for every learner;
/// for a goal with chapters, Study over the Chapters, Lessons and Saved tabs too, each a short index
/// of the maps that open, then on Chapters the ones not made yet. Opened from a subject, it starts at
/// that subject's maps in the tab it opens, unfolded.
struct MindMapsScreen: View {
  @Environment(LearnerSummaryStore.self) private var learner

  var subjectKey: String?

  var body: some View {
    if let summary = learner.summary.value {
      let goal = summary.shownGoal.flatMap { $0.hasChapterMindMaps ? $0 : nil }

      MindMapsPage(goal: goal, subjectKey: subjectKey)
        .id(goal?.id)
    }
  }
}

extension LearnerGoal {
  /// Core's `hasChapterMindMaps`: only learn and exam goals' chapters have maps.
  var hasChapterMindMaps: Bool {
    kind == .learn || kind == .exam
  }
}

/// Which maps the page lists: the learner's own, or one of a goal's tabs.
private enum MindMapsTab: Hashable {
  case yours
  case goal(GoalMindMaps.Tab)
}

/// One goal's maps beside the learner's own: switching goals starts the page over, its tab and kept
/// rows included. The box that makes a map is kept here, above the panes, so a resize keeps it.
private struct MindMapsPage: View {
  @Environment(AppRouter.self) private var router
  @Environment(MindMapsStore.self) private var store
  @Environment(OwnMindMapsStore.self) private var own

  let goal: LearnerGoal?
  let subjectKey: String?

  @State private var tab: MindMapsTab?
  @State private var keptSaves = KeptRows<SavedMindMap>()
  @State private var maker = MindMapMaker()

  var body: some View {
    Group {
      if let goal {
        goalPage(goal)
      } else {
        ownPage
      }
    }
    .barTitleAfterHero(
      String(localized: "Mind maps", table: "MindMaps", comment: "Title of the mind maps page")
    )
    // Each map of theirs on its way shows where it stands.
    .task(id: own.list.value?.mindMaps.contains { $0.status.isOnItsWay } == true) {
      await own.followList()
    }
    .onDisappear { maker.leave() }
  }

  private var title: LocalizedStringResource {
    LocalizedStringResource("Mind maps", table: "MindMaps", comment: "Title of the mind maps page")
  }

  /// A learner without chapter maps: their own maps alone, no tabs.
  private var ownPage: some View {
    let list = own.list

    return Group {
      switch list.state {
      case .loaded, .empty:
        ownMaps(list.value?.mindMaps ?? [])
      case .failed:
        MindMapUnreachable {
          Task { await list.refresh() }
        }
      case .idle, .loading:
        ProgressView()
      }
    }
    .loads(list)
  }

  private func ownMaps(_ maps: [OwnMindMap]) -> some View {
    ZoonkList {
      Section {
        PageHeader(title) {
          if !maps.isEmpty {
            newMapButton
          }
        }
      }

      OwnMapsTab(maps: maps, maker: maker)
    }
    .lonePage()
  }

  private func goalPage(_ goal: LearnerGoal) -> some View {
    let list = store.list(goalId: goal.id)
    let stop = store.shownStop(goalId: goal.id)

    // The offer's stop holds until a read lifts it; its day, by this device's clock, only says
    // when to read the offer again, whichever tab is shown and with no chapter listed.
    return OpeningClock(availableAt: stop?.availableAt) { now in
      let isOver = stop?.isOver(at: now) ?? false

      content(list: list, goal: goal)
        .task(id: isOver) {
          if isOver {
            await store.readOfferAgain(goalId: goal.id, now: now)
          }
        }
    }
    .loads(list, own.list)
    .mindMapSaveVisit()
    .forgetsKeptRows($keptSaves)
    // One follower for every map on its way, each at its own pace.
    .task(id: Following(goalId: goal.id, maps: list.value)) {
      await store.followList(goalId: goal.id)
    }
  }

  @ViewBuilder
  private func content(list: Resource<GoalMindMaps>, goal: LearnerGoal) -> some View {
    let ownList = own.list

    switch (list.state, ownList.state) {
    case (.loaded(let maps), .loaded), (.loaded(let maps), .empty):
      let ownMaps = ownList.value?.mindMaps ?? []
      // The learner's own maps lead once they have any; until then the server's pick.
      let shown = tab ?? (ownMaps.isEmpty ? .goal(maps.firstTab) : .yours)
      let notMade = maps.notMade

      // Main's right column: beside the maps on every tab where there's room, so the page keeps
      // its width as tabs switch; without it, the list follows the chapters' maps.
      PaneBeside(isAvailable: !notMade.isEmpty, paneEdge: .trailing, primaryShare: 0.62) {
        ZoonkList {
          MindMapCreateSection(goalId: goal.id, maps: maps, notMade: notMade)
        }
      } content: { isBeside in
        ScrollViewReader { proxy in
          ZoonkList {
            Section {
              // New map ends the title row on every tab but an empty Yours, where the maker's box
              // under it makes it needless.
              PageHeader(title) {
                if shown != .yours || !ownMaps.isEmpty {
                  newMapButton
                }
              }

              PageTabs {
                tabPicker(ownMaps: ownMaps, maps: maps)
              }
              .layoutCellControl("segmented")
              .listRowSeparator(.hidden)
            }

            switch shown {
            case .yours:
              OwnMapsTab(maps: ownMaps, maker: maker)
            case .goal(.chapters):
              MindMapChaptersTab(
                goalId: goal.id, maps: maps, subjectKey: subjectKey, listsNotMade: !isBeside)
            case .goal(.lessons):
              MindMapLessonsTab(goalId: goal.id, maps: maps, subjectKey: subjectKey)
            case .goal(.saved):
              MindMapSavedTab(goalId: goal.id, maps: maps, kept: $keptSaves)
            }
          }
          .onAppear {
            if tab == nil {
              tab = shown
            }

            if let subjectKey {
              proxy.scrollTo(subjectKey, anchor: .top)
            }
          }
        }
        .lonePage(!isBeside)
        // Study opens what the tab counts, where this device last was in it. The bar is the maps'
        // own, as main's, so it ends where their column ends, not under the list beside them.
        .bottomBar {
          switch shown {
          case .yours:
            EmptyView()
          case .goal(let goalTab):
            if count(goalTab, maps: maps) > 0 {
              Button {
                router.open(.mindMapStudy(goalId: goal.id, tab: goalTab))
              } label: {
                Text(
                  "Study maps", tableName: "MindMaps",
                  comment:
                    "Button on the Mind maps page that starts studying its maps.")
              }
              .buttonStyle(.mainAction)
              .keyboardShortcut(.defaultAction)
            }
          }
        }
      }
    // No chapter has a map yet, nor anything saved: the learner's own maps alone.
    case (.empty, .loaded), (.empty, .empty):
      ownMaps(ownList.value?.mindMaps ?? [])
    case (.failed, _), (_, .failed):
      MindMapUnreachable {
        Task {
          await list.refresh()
          await ownList.refresh()
        }
      }
    default:
      ProgressView()
    }
  }

  private func tabPicker(ownMaps: [OwnMindMap], maps: GoalMindMaps) -> some View {
    Picker(selection: $tab) {
      Text(
        "Yours \(ownMaps.count)", tableName: "MindMaps",
        comment: "Tab of the mind maps the learner made or saved, with how many"
      )
      .tag(Optional(MindMapsTab.yours))

      ForEach(GoalMindMaps.Tab.allCases, id: \.self) { tab in
        tabTitle(tab, maps: maps)
          .tag(Optional(MindMapsTab.goal(tab)))
      }
    } label: {
      Text("Maps", tableName: "MindMaps", comment: "Picks which maps the page lists")
    }
    .pickerStyle(.segmented)
  }

  /// Main's "New map": the page's own action, small at the end of its title row, as main's is
  /// where no bar holds it.
  private var newMapButton: some View {
    Button {
      router.present(.mindMapMaker)
    } label: {
      Label {
        Text("New map", tableName: "MindMaps", comment: "Opens the box that makes a mind map")
      } icon: {
        Image(systemName: "plus")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.small)
    .keyboardShortcut("n", modifiers: .command)
  }

  /// Each tab with what Study opens on it.
  private func tabTitle(_ tab: GoalMindMaps.Tab, maps: GoalMindMaps) -> Text {
    let count = count(tab, maps: maps)

    return switch tab {
    case .chapters:
      Text(
        "Chapter maps \(count)", tableName: "MindMaps",
        comment: "Tab of chapter mind maps, with how many open")
    case .lessons:
      Text(
        "Lesson maps \(count)", tableName: "MindMaps",
        comment: "Tab of lesson maps, with how many open")
    case .saved:
      Text(
        "Saved \(count)", tableName: "MindMaps",
        comment: "[saved-maps-tab] Tab of the learner's saved maps, with how many open")
    }
  }

  /// What Study opens on the tab.
  private func count(_ tab: GoalMindMaps.Tab, maps: GoalMindMaps) -> Int {
    switch tab {
    case .chapters:
      maps.chapters.count { $0.status == .ready }
    case .lessons:
      maps.lessonGroups.reduce(0) { $0 + $1.lessonIds.count }
    case .saved:
      maps.saved.count { $0.available && store.saves.isSaved($0.key, server: true) }
    }
  }
}

/// The learner's own maps, newest first, each with its picture; with none yet, the box that makes
/// one.
private struct OwnMapsTab: View {
  @Environment(AppRouter.self) private var router

  let maps: [OwnMindMap]
  let maker: MindMapMaker

  var body: some View {
    if maps.isEmpty {
      MindMapMakerBox(maker: maker) { id in
        router.open(.ownMindMap(id: id))
      }
    } else {
      Section {
        ForEach(maps) { map in
          Button {
            router.open(.ownMindMap(id: map.id))
          } label: {
            OwnMindMapRow(map: map)
          }
        }
      }
    }
  }
}

/// A map of the learner's: its picture once drawn, a quiet square while it's on its way, its title,
/// and under it that it's on its way, or who can open it when only the learner can.
struct OwnMindMapRow: View {
  let map: OwnMindMap

  var body: some View {
    ListRow(map.shownTitle, description: state) {
      if let thumbnail = map.image?.thumbnailUrl.flatMap(URL.init(string:)) {
        MindMapSlot(picture: thumbnail)
      } else {
        MindMapSlot(.filled) {
          EmptyView()
        }
      }
    } trailing: {
      EmptyView()
    }
    .disclosureChevron()
  }
}

/// What the follower's pace depends on: it starts again when that changes.
private struct Following: Hashable {
  let goalId: String
  let drawing: Bool
  let writing: Bool

  init(goalId: String, maps: GoalMindMaps?) {
    self.goalId = goalId
    drawing = maps?.chapters.contains { $0.status == .drawing } ?? false
    writing = maps?.chapters.contains { $0.status == .writingLessons } ?? false
  }
}

extension OwnMindMapRow {
  /// Main's `useRowState`.
  private var state: Text? {
    if map.status.isOnItsWay {
      return Text(
        "Being made", tableName: "MindMaps",
        comment: "Under a mind map in the learner's list while it's still being made.")
    }

    guard map.isPrivate else {
      return nil
    }

    return map.shareCode != nil
      ? Text(
        "Shared by link", tableName: "MindMaps",
        comment:
          "Under a mind map in the learner's list that only they can open, made from their own material, whose link they shared: anyone with the link can see it."
      )
      : Text(
        "Only you can see it", tableName: "MindMaps",
        comment:
          "Under a mind map in the learner's list made from their own material: only they can open it."
      )
  }
}

// MARK: - Chapters

private struct MindMapChaptersTab: View {
  let goalId: String
  let maps: GoalMindMaps
  let subjectKey: String?
  /// False while the list of chapters without a map sits in its own pane beside this one.
  let listsNotMade: Bool

  var body: some View {
    let index = maps.chapters.filter { $0.status == .ready }

    MindMapIndex(items: index, subject: \.subject, opensAt: subjectKey) { map in
      MindMapRow(goalId: goalId, map: map, place: .library)
    }

    let notMade = maps.notMade

    if listsNotMade, !notMade.isEmpty {
      MindMapCreateSection(goalId: goalId, maps: maps, notMade: notMade)
    } else if index.isEmpty {
      EmptyTab {
        Text(
          "No mind maps yet", tableName: "MindMaps", comment: "Title when no chapter has a map")
      } description: {
        // A finished chapter's map is claimed like any other, so it waits while the maps are used up.
        if maps.createOffer.stop == nil {
          Text(
            "Your plan's chapters show here once they're ready, each with its mind map.",
            tableName: "MindMaps", comment: "Why the mind maps page has no chapters yet")
        }
      }
    }
  }
}

/// Main's `NotMadeYet`: the chapters without a map, the next few first and the rest folded by
/// subject, or behind one row when the goal has none, with one line for where they stand. At the
/// cap nothing here can start, so the limit leads and the chapters fold behind one row; a map on its
/// way or one that didn't finish stays in sight.
private struct MindMapCreateSection: View {
  private static let foldedKey = "noMap"

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(MindMapsStore.self) private var store
  @Environment(SettingsStore.self) private var settings
  @State private var unfolded: Set<String> = []

  let goalId: String
  let maps: GoalMindMaps
  let notMade: [ChapterMindMap]

  /// The offer's stop takes the rows' Create until a read lifts it.
  var body: some View {
    let stop = store.shownStop(goalId: goalId)

    section(stop: stop, canStart: stop == nil)
      .loads(settings.allowance, refreshable: false)
  }

  /// A failed map's row keeps its Try again, whose retry is free.
  @ViewBuilder
  private func section(stop: MindMapAllowanceStop?, canStart: Bool) -> some View {
    let offer = maps.createOffer
    let line = line(offer, stop: stop, canStart: canStart)
    let isStopped = if case .stopped = line { true } else { false }
    let order = NotMadeOrder(notMade, studied: Set(maps.lessonGroups.map(\.chapterId)))

    Section {
      if canStart, offer.stop == nil, showsLessonsNote {
        Text(
          "Creating maps counts toward your free lessons.", tableName: "MindMaps"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .listRowSeparator(.hidden)
      }

      if isStopped, let line {
        lineView(line)
          .listRowSeparator(.hidden)
          .announcesStatus(note(line))

        foldedRows
      } else {
        ForEach(order.next) { row($0, canStart: canStart) }

        restRows(order.restGroups, canStart: canStart)
      }
    } header: {
      SectionTitle(
        Text(
          "Chapters without a map", tableName: "MindMaps",
          comment:
            "Heading over the chapters whose mind map hasn't been made yet, each with a button that makes it."
        )
      ) {
        if let left = mapsLeft(offer, stop: stop) {
          MapsLeft(allowance: left)
        } else {
          Text(verbatim: notMade.count.formatted(.number.locale(.appLanguage)))
        }
      }
    }

    // A stop the page holds takes "Create all" too: each map it would start is refused.
    let offersAll = offer.startable > 1 && canStart

    // Under the rows, so a line that appears moves nothing the learner is about to tap.
    if offersAll || (line != nil && !isStopped) {
      Section {
        VStack(alignment: .leading, spacing: 12) {
          if offersAll {
            BusyButton(isBusy: store.creatingAll.contains(goalId), icon: .create) {
              Task { await store.createAll(goalId: goalId) }
            } label: {
              Text(
                "Create all", tableName: "MindMaps")
            }
            .buttonStyle(.outline)
            .controlSize(.large)
          }

          if let line {
            lineView(line)
          }
        }
        .listRowSeparator(.hidden)
        .announcesStatus(note(line))
      }
    }
  }

  @ViewBuilder
  private var foldedRows: some View {
    let inSight = notMade.filter(\.needsAttention)
    let away = notMade.filter { !$0.needsAttention }

    ForEach(inSight) { row($0, canStart: false) }

    if !away.isEmpty {
      MoreRowsFold(
        words: unfolded.contains(Self.foldedKey)
          ? Text(
            "Show fewer chapters", tableName: "Plan",
            comment: "Folds a phase's chapters back to the ones around the next")
          : Text(
            "\(away.count) chapters with no map", tableName: "MindMaps",
            comment:
              "The one row the chapters without a map fold behind once no new map can start"),
        isUnfolded: $unfolded.contains(Self.foldedKey))

      if unfolded.contains(Self.foldedKey) {
        ForEach(away) { row($0, canStart: false) }
      }
    }
  }

  @ViewBuilder
  private func restRows(_ groups: [NotMadeOrder.Group], canStart: Bool) -> some View {
    ForEach(groups, id: \.key) { group in
      FoldRow(isUnfolded: $unfolded.contains(group.key)) {
        HStack {
          Group {
            if let name = group.name {
              Text(name)
            } else if unfolded.contains(group.key) {
              Text(
                "Show fewer chapters", tableName: "Plan",
                comment: "Folds a phase's chapters back to the ones around the next")
            } else {
              Text(
                "\(group.chapters.count) more chapters", tableName: "Plan",
                comment: "Shows the phase's chapters left out around the next one")
            }
          }
          .typeStyle(group.name == nil ? .body : .rowTitle)
          .foregroundStyle(group.name == nil ? .mutedForeground : Color(.foreground))

          if group.name != nil {
            Spacer(minLength: 8)
            Text(verbatim: group.chapters.count.formatted(.number.locale(.appLanguage)))
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
          }
        }
      }

      if unfolded.contains(group.key) {
        ForEach(group.chapters) { row($0, canStart: canStart) }
      }
    }
  }

  private var mapsItem: LearnerAllowance.Item? {
    settings.allowance.value?.items?.items.first { $0.kind == "mindMap" }
  }

  /// Main's `useMapsLeft`: a free learner's maps for the day, from three left, while fewer can
  /// start than are ready to make.
  private func mapsLeft(_ offer: MindMapCreateOffer, stop: MindMapAllowanceStop?) -> Allowance? {
    guard learner.summary.value?.tier == .free, offer.stop == nil, stop == nil,
      let total = mapsItem?.dailyLimit, offer.startable < offer.eligible,
      offer.startable <= LearnerAllowance.showsFrom
    else {
      return nil
    }

    return Allowance(left: offer.startable, total: total)
  }

  /// Main's `getStopAllowance`: the day's maps or the month's, as the cells a stop draws.
  private func stopAllowance(_ limit: MindMapLimit) -> Allowance? {
    guard limit.resource == .mindMap, let item = mapsItem else {
      return nil
    }

    let total = if case .usedUp = limit.limit { item.rollingLimit } else { item.dailyLimit }
    return total.map { Allowance(left: 0, total: $0) }
  }

  private func line(_ offer: MindMapCreateOffer, stop: MindMapAllowanceStop?, canStart: Bool)
    -> MindMapsCreateLine?
  {
    MindMapsCreateLine(
      maps: maps, stop: stop, canStart: canStart,
      unreachable: store.createAllFailures[goalId] == .unreachable,
      tier: learner.summary.value?.tier ?? .free)
  }

  @ViewBuilder
  private func lineView(_ line: MindMapsCreateLine) -> some View {
    switch line {
    case .unreachable:
      FailureLine(
        message: LocalizedStringResource(
          "We couldn't reach the server. Check your connection.", table: "MindMaps"))
    case .stopped(let limit) where limit.resource == .mindMap:
      LimitNotice(limit: limit.limit, kind: .mindMaps, allowance: stopAllowance(limit))
    case .stopped(let limit):
      LimitNotice(limit: limit.limit, words: limit.words(now:))
    case .onTheWay, .fewer:
      Text(verbatim: note(line) ?? "")
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }

  /// The line's words, when it's a note of the block's own rather than a notice.
  private func note(_ line: MindMapsCreateLine?) -> String? {
    switch line {
    case .onTheWay(let count):
      String(
        localized: "\(count) on the way. You can leave while they're made.", table: "MindMaps",
        locale: .appLanguage, comment: "How many chapter maps are being made now")
    case .fewer(let count):
      String(
        localized: "You can create \(count) more maps right now.", table: "MindMaps",
        locale: .appLanguage,
        comment:
          "Fewer chapter maps can start than are ready to make: as many as the allowance lets")
    case .unreachable, .stopped, nil:
      nil
    }
  }

  private func row(_ map: ChapterMindMap, canStart: Bool) -> some View {
    MindMapRow(goalId: goalId, map: map, place: .notMade(canStart: canStart))
  }

  /// Rows don't repeat that writing lessons spends free lessons: this says it once, when a row
  /// would write them.
  private var showsLessonsNote: Bool {
    learner.summary.value?.tier != .plus
      && notMade.contains { map in
        map.status == .available && map.lessonsToWrite > 0
          && !store.requesting.contains(map.chapterId)
          && store.failure(goalId: goalId, chapterId: map.chapterId)?.hidesCreate(at: .now) != true
      }
  }
}

// MARK: - Lessons

private struct MindMapLessonsTab: View {
  let goalId: String
  let maps: GoalMindMaps
  let subjectKey: String?

  var body: some View {
    if maps.lessonGroups.isEmpty {
      EmptyTab {
        Text(
          "No lesson maps yet", tableName: "MindMaps",
          comment: "The Lessons tab before any lesson map")
      } description: {
        Text(
          "Every lesson ends with one.",
          tableName: "MindMaps", comment: "The Lessons tab before any lesson map")
      }
    } else {
      let groups = maps.lessonGroups.compactMap { group in
        maps.chapter(group.chapterId).map { LessonGroupItem(group: group, chapter: $0) }
      }

      MindMapIndex(items: groups, subject: \.chapter.subject, opensAt: subjectKey) { item in
        LessonGroupRow(goalId: goalId, item: item)
      }
    }
  }
}

private struct LessonGroupItem: Identifiable {
  let group: LessonMapGroup
  let chapter: ChapterMindMap

  var id: String { group.chapterId }
}

/// One row per chapter, opening the Lessons deck at its first map.
private struct LessonGroupRow: View {
  @Environment(AppRouter.self) private var router

  let goalId: String
  let item: LessonGroupItem

  var body: some View {
    Button {
      router.open(
        .mindMapStudy(
          goalId: goalId, tab: .lessons, start: MindMapPosition(chapterId: item.group.chapterId)))
    } label: {
      // Main's row has no square: a lesson map has no picture to show in one.
      ListRow(Text(item.chapter.title), descriptionFacts: facts)
        .accessibilityElement(children: .combine)
        .disclosureChevron()
    }
  }

  /// "Chapter 5 · 6 lesson maps".
  private var facts: [String] {
    [
      String(
        localized: "Chapter \(item.chapter.position)", table: "MindMaps",
        locale: .appLanguage, comment: "A chapter's number"),
      String(
        localized: "\(item.group.count) lesson maps", table: "MindMaps",
        locale: .appLanguage, comment: "How many of a chapter's lessons have a map"),
    ]
  }
}

// MARK: - Saved

private struct MindMapSavedTab: View {
  @Environment(MindMapsStore.self) private var store
  @Environment(SaveVisit<SaveTarget>.self) private var visit

  let goalId: String
  let maps: GoalMindMaps
  @Binding var kept: KeptRows<SavedMindMap>

  var body: some View {
    let (open, gone) = kept.sections(maps.saved, available: \.available) {
      store.saves.isSaved($0.key, server: true)
    }

    if open.isEmpty, gone.isEmpty {
      Section {
        VStack(alignment: .leading, spacing: 32) {
          Text(
            "Tap the bookmark on a map to keep it here.", tableName: "MindMaps",
            comment: "The Saved tab before the learner saves a map"
          )
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          BookmarkHint(item: .map)
        }
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }
    }

    Section {
      ForEach(open) { save in
        SavedRow(
          goalId: goalId, save: save, chapter: save.chapterId.flatMap(maps.chapter),
          isListed: maps.saved.contains { $0.key == save.key }
        ) {
          kept.keep(save, shown: open)
        }
      }
    }

    if !gone.isEmpty {
      Section {
        ForEach(gone) { save in
          UnavailableSaveRow(
            title: save.title,
            remove: Text("Remove", tableName: "MindMaps", comment: "[unsave] Removes a saved map"),
            spoken: Text(
              "Remove \(save.title) from saved maps", tableName: "MindMaps",
              comment: "What screen readers say for Remove, naming the map.")
          ) {
            visit.set(
              false, SaveTarget(key: save.key, title: save.title, chapterId: nil), goalId: goalId,
              in: store.saves)
          } detail: {
            SavedKind(kind: save.kind)
          }
        }
      } header: {
        SectionTitle(
          Text(
            "No longer available", tableName: "MindMaps"))
      }
    }
  }
}

extension SavedMindMap: Identifiable {
  var id: MindMapKey { key }
}

/// Opens the Saved deck at this map; its bookmark, a swipe or its menu takes it out, and the row
/// stays with its bookmark empty until the learner leaves the page, opening its kind's deck.
private struct SavedRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(MindMapsStore.self) private var store
  @Environment(SaveVisit<SaveTarget>.self) private var visit

  let goalId: String
  let save: SavedMindMap
  let chapter: ChapterMindMap?
  /// The last read lists it: a row kept after its removal isn't.
  let isListed: Bool
  let keep: () -> Void

  var body: some View {
    let isSaved = store.saves.isSaved(save.key, server: isListed)

    HStack(spacing: RowSaveToggle.gap) {
      Button {
        router.open(
          .mindMapStudy(
            goalId: goalId, tab: MindMapDeck.tab(opening: save, isSaved: isSaved),
            start: save.chapterId.map { MindMapPosition(chapterId: $0, key: save.key) }))
      } label: {
        MarkedRow(alignment: .center) {
          MindMapSlot(MindMapSlotLook(kind: save.kind, picture: thumbnail)) {
            Image(systemName: save.kind == .lesson ? LessonMapView.symbol : "map")
              .foregroundStyle(.mutedForeground)
          }
          .layoutPart(.mark, words: false)
        } content: {
          VStack(alignment: .leading, spacing: 2) {
            Text(save.title)
              .layoutPart(.label, text: Text(save.title))
              .typeStyle(.rowTitle)
              .foregroundStyle(Color(.foreground))

            SavedKind(kind: save.kind)
              .layoutPart(.note)
          }
          .accessibilityElement(children: .combine)
        } end: {
          EmptyView()
        }
      }

      RowSaveToggle(
        isSaved: isSaved,
        save: Text("Save \(save.title)", tableName: "MindMaps"),
        saved: Text(
          "Saved \(save.title)", tableName: "MindMaps",
          comment:
            "[map-bookmark] Read aloud for the bookmark on a saved mind map's row, which removes it: says the map {title} is saved."
        )
      ) {
        toggle(isSaved)
      }
    }
    .layoutRow(.listGroup)
    .savesFromRow(
      isSaved: isSaved, save: MindMapSaveWords.save,
      remove: Text(
        "Remove from saved", tableName: "MindMaps",
        comment: "Takes a map out of the learner's saved maps")
    ) {
      toggle(isSaved)
    }
  }

  private func toggle(_ isSaved: Bool) {
    keep()
    visit.set(
      !isSaved, SaveTarget(key: save.key, title: save.title, chapterId: save.chapterId),
      goalId: goalId, in: store.saves)
  }

  private var thumbnail: URL? {
    chapter?.image.flatMap { URL(string: $0.thumbnailUrl ?? $0.url) }
  }
}

/// A saved map's kind, as main's Saved tab names it in place of a chapter's number.
private struct SavedKind: View {
  let kind: SavedMindMapKind

  var body: some View {
    Group {
      switch kind {
      case .chapter:
        Text(
          "Chapter map", tableName: "MindMaps",
          comment: "A kind of mind map: one for a whole chapter.")
      case .lesson:
        Text(LessonMapView.name)
      }
    }
    .typeStyle(.meta)
    .foregroundStyle(.mutedForeground)
  }
}

/// A tab without maps yet: what will show there, and how.
private struct EmptyTab<Title: View, Description: View>: View {
  @ViewBuilder let title: Title
  @ViewBuilder let description: Description

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 4) {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))

        description
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
      .layoutBlock(.heading, text: title as? Text)
      .listRowSeparator(.hidden)
    }
  }
}

// MARK: - Index

/// Main's bounded index: sections stay open while there are 12 maps or fewer, past that each
/// subject folds to its header; without subjects, the first 8 and "Show all".
private struct MindMapIndex<Item: Identifiable, Row: View>: View {
  let items: [Item]
  let subject: (Item) -> ChapterMindMap.Subject?
  @ViewBuilder let row: (Item) -> Row

  @State private var unfolded: Set<String>
  @State private var showsAll = false

  /// `opensAt` starts with that subject unfolded.
  init(
    items: [Item], subject: @escaping (Item) -> ChapterMindMap.Subject?, opensAt: String? = nil,
    @ViewBuilder row: @escaping (Item) -> Row
  ) {
    self.items = items
    self.subject = subject
    self.row = row
    _unfolded = State(initialValue: opensAt.map { [$0] } ?? [])
  }

  private static var openLimit: Int { 12 }
  private static var shortList: Int { 8 }

  var body: some View {
    let groups = groups
    let hasSubjects = groups.contains { $0.subject != nil }

    if items.count <= Self.openLimit {
      ForEach(groups, id: \.key) { group in
        Section {
          ForEach(group.items) { row($0) }
        } header: {
          if let subject = group.subject {
            SectionTitle(Text(subject.name)) {
              Text(verbatim: group.items.count.formatted(.number.locale(.appLanguage)))
            }
          }
        }
        .id(group.key)
      }
    } else if hasSubjects {
      ForEach(groups, id: \.key) { group in
        Section {
          FoldRow(isUnfolded: $unfolded.contains(group.key)) {
            SectionTitle(Text(group.subject?.name ?? "")) {
              Text(verbatim: group.items.count.formatted(.number.locale(.appLanguage)))
            }
          }

          if unfolded.contains(group.key) {
            ForEach(group.items) { row($0) }
          }
        }
        .id(group.key)
      }
    } else {
      Section {
        ForEach(showsAll ? items : Array(items.prefix(Self.shortList))) { row($0) }

        if !showsAll {
          Button {
            showsAll = true
          } label: {
            Text(
              "Show all \(items.count)", tableName: "MindMaps",
              comment: "Shows every map of the tab")
          }
        }
      }
    }
  }

  /// In order of each subject's first map; maps without one are one group.
  private var groups: [IndexGroup] {
    var groups: [IndexGroup] = []

    for item in items {
      let subject = subject(item)
      let key = subject?.key ?? ""

      if let index = groups.firstIndex(where: { $0.key == key }) {
        groups[index].items.append(item)
      } else {
        groups.append(IndexGroup(key: key, subject: subject, items: [item]))
      }
    }

    return groups
  }

  private struct IndexGroup {
    let key: String
    let subject: ChapterMindMap.Subject?
    var items: [Item]
  }
}

/// The one line under "Create all": the first of these that applies. What stops the learner
/// outranks what's in progress. Each map on its way, and each that didn't finish with its Try again,
/// says so in its own row, and their group opens on arrival.
enum MindMapsCreateLine: Equatable {
  case unreachable
  case onTheWay(Int)
  case stopped(MindMapLimit)
  case fewer(Int)

  init?(
    maps: GoalMindMaps, stop: MindMapAllowanceStop?, canStart: Bool, unreachable: Bool,
    tier: LearnerTier
  ) {
    let offer = maps.createOffer
    // As main's, only the chapters under "Chapters without a map": the others' rows say where they stand.
    let onTheWay = maps.chapters.count { $0.status.isOnItsWay }

    if unreachable {
      self = .unreachable
    } else if offer.startable == 0, !canStart, let stop {
      self = .stopped(stop.limit(tier: tier))
    } else if onTheWay > 0 {
      self = .onTheWay(onTheWay)
    } else if offer.startable > 0, offer.startable < offer.eligible {
      self = .fewer(offer.startable)
    } else {
      return nil
    }
  }
}

/// Main's `MapsLeft`: what's left of a free learner's maps today, as cells with the count beside them.
private struct MapsLeft: View {
  let allowance: Allowance

  var body: some View {
    HStack(spacing: 12) {
      AllowanceCells(allowance: allowance)

      Text(
        "\(allowance.left) left today", tableName: "MindMaps",
        comment:
          "Beside the cells of mind maps a free learner can still start today, as in “2 left today”."
      )
    }
  }
}
