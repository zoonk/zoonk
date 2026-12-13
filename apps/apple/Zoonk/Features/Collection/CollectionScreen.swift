import SwiftUI

/// Main's collection: the buddy wearing its pair, the Challenge wins medal beside it once there's a
/// win, every pair the learner owns or can earn, and the one to go for next.
struct CollectionScreen: View {
  @Environment(BuddyStore.self) private var store

  var body: some View {
    Group {
      switch (store.collection.state, store.status.state) {
      case (.loaded(let collection), .loaded(let status)):
        CollectionContent(collection: collection, status: status)
      case (.failed, _), (_, .failed):
        PageLoadFailure {
          Label {
            Text(CollectionCopy.title)
          } icon: {
            Image(systemName: "eyeglasses")
          }
        } description: {
          Text(
            "Something went wrong. Try again.", tableName: "Buddy",
            comment: "The collection couldn't be read")
        } retry: {
          async let collection: Void = store.collection.refresh()
          async let status: Void = store.status.refresh()
          _ = await (collection, status)
        }
      default:
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .barTitleAfterHero(String(localized: CollectionCopy.title))
    .loads(store.collection, store.status)
  }
}

private struct CollectionContent: View {
  @Environment(BuddyStore.self) private var store
  @Environment(TodayStore.self) private var today
  @Environment(AppRouter.self) private var router

  let collection: BuddyCollection
  let status: BuddyStatus

  @State private var previewing: PreviewedPair?
  @State private var isTrophyOpen = false
  /// A start tapped in a pair's sheet, opened once the sheet is gone.
  @State private var pendingOpen: CollectionOpens?
  /// Says a pair didn't go on, while the learner is on the page.
  @State private var wearing = VisitRequest<Bool>()
  /// Says a pair's start didn't open, while the learner is on the page.
  @State private var opening = VisitRequest<CollectionOpening>()

  private var worn: GlassesPair {
    BuddyGlasses(rawValue: collection.worn.rawValue).map(GlassesPair.init) ?? .round
  }

  private var look: BuddyLook {
    BuddyLook(
      kind: status.buddy.kind, glasses: worn.glasses,
      belt: ProgressBelt(rawValue: status.belt.color) ?? .white, energy: status.energy.current,
      studiedToday: status.energy.studiedToday)
  }

  private var name: String {
    buddyName(kind: status.buddy.kind, name: status.buddy.name)
  }

  private var pairs: [(pair: GlassesPair, item: CollectionPair)] {
    collection.glasses.compactMap { item in item.pair.map { ($0, item) } }
  }

  private var next: (pair: GlassesPair, item: CollectionPair)? {
    guard let key = collection.next?.rawValue else {
      return nil
    }

    return pairs.first { $0.pair.rawValue == key && !$0.item.owned }
  }

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(CollectionCopy.title)
      }

      Section {
        CollectionHero(look: look, trophy: collection.trophy?.value1) {
          isTrophyOpen = true
        }
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }

      Section {
        GlassesGrid(pairs: pairs, worn: worn) { pair, owned in
          if owned {
            wear(pair)
          } else {
            previewing = PreviewedPair(pair: pair)
          }
        }
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)

        if wearing.outcome == false {
          FailureLine(
            message: LocalizedStringResource(
              "We couldn't save your buddy. Try again.", table: "Buddy",
              comment: "Saving the buddy failed")
          )
          .typeStyle(.note)
          .listRowSeparator(.hidden)
        }
      } header: {
        SectionTitle(Text("Glasses", tableName: "Buddy", comment: "Title of the buddy's glasses"))
      }

      if let next, let opens = next.item.opens?.value1 {
        Section {
          Button {
            open(opens)
          } label: {
            ListRow(next.pair.action(buddy: name)) {
              GlassesMark(pair: next.pair, tone: .outline)
                .frame(width: 40)
            }
            .disclosureChevron()
          }
          .accessibilityAddTraits(.isButton)
        }
      }

      if opening.outcome == .failed {
        Section {
          FailureLine(
            message: LocalizedStringResource(
              "We couldn't open this step. Try again.", table: "Today",
              comment: "Under a step of the day, or a mission, that didn't open")
          )
          .typeStyle(.note)
        }
      }
    }
    .sheet(item: $previewing, onDismiss: openPending) { previewed in
      if let item = pairs.first(where: { $0.pair == previewed.pair })?.item {
        GlassesPreviewSheet(look: look, buddy: name, pair: previewed.pair, item: item) { opens in
          pendingOpen = opens
          previewing = nil
        }
      }
    }
    .sheet(isPresented: $isTrophyOpen) {
      if let trophy = collection.trophy?.value1 {
        TrophySheet(trophy: trophy)
      }
    }
    .onDisappear {
      wearing.leave()
      opening.leave()
    }
  }

  private func wear(_ pair: GlassesPair) {
    guard pair != worn else { return }

    wearing.run { [store] in
      if case .failed = await store.wear(pair.glasses) {
        return false
      }

      return nil
    }
  }

  /// What a pair's sheet started opens over the page once the sheet is gone.
  private func openPending() {
    guard let opens = pendingOpen else { return }
    pendingOpen = nil
    open(opens)
  }

  /// The feature that earns a pair, by its normal door: the next row's and its sheet's start.
  private func open(_ opens: CollectionOpens) {
    switch opens {
    case .CollectionOpensStop(let stop):
      let request = StopRequest(goalID: stop.goalId, setID: stop.setId, stopKey: stop.stopKey)

      opening.run { [today] in
        switch await today.start(request) {
        case .done(let destination): .opened(destination)
        case .failed: .failed
        case .obsolete: nil
        }
      } then: { [router] outcome in
        guard case .opened(let destination) = outcome else { return }

        // What changed since the page was read shows on Today, as a tap there would.
        if case .changed = destination {
          router.showRoot(of: .today)
        } else {
          router.openStudy(destination)
        }
      }
    case .CollectionOpensCall(let call):
      router.open(.languageUnit(chapterId: call.chapterId))
    case .CollectionOpensBuddy:
      router.showRoot(of: .buddy)
    case .CollectionOpensExamSpeaking:
      router.open(.exam(speaking: true))
    case .CollectionOpensMindMaps:
      router.open(.mindMaps())
    case .CollectionOpensMistakes:
      router.open(.mistakePractice())
    case .CollectionOpensMockChooser:
      router.open(.mockChooser)
    case .CollectionOpensToday:
      router.showRoot(of: .today)
    case .CollectionOpensPronunciation(let pronunciation):
      router.open(.pronunciation(goalId: pronunciation.goalId))
    case .CollectionOpensUnknown:
      break
    }
  }
}

/// How a pair's start, a stop of the goal's set, ended for the visit that asked.
private enum CollectionOpening: Equatable {
  case opened(StudyDestination)
  case failed
}

private struct PreviewedPair: Identifiable {
  let pair: GlassesPair
  var id: GlassesPair { pair }
}

/// The buddy wearing its pair and, once there's a win, the medal with the wins beside it, smaller,
/// opening the trophy.
private struct CollectionHero: View {
  let look: BuddyLook
  let trophy: ChallengeWinsTrophy?
  let openTrophy: () -> Void

  @ScaledMetric(relativeTo: .largeTitle) private var height = 176.0
  @ScaledMetric(relativeTo: .largeTitle) private var medal = 40.0

  var body: some View {
    // Two equal halves, so a long label wraps in its own and the buddy keeps the middle of its.
    HStack(spacing: 16) {
      BuddyFigure(look: look, height: height, expression: .happy)
        .accessibilityHidden(true)
        .layoutBlock(.graphic)
        .frame(maxWidth: trophy == nil ? nil : .infinity)

      if let trophy {
        Button(action: openTrophy) {
          VStack(spacing: 4) {
            ChallengeMedal(tier: MedalTier(trophy.tier))
              .frame(width: medal, height: medal)
              .padding(.bottom, 4)

            BigQuantity(trophy.count.formatted(.number.locale(.appLanguage)), style: .readout)

            Text(CollectionCopy.challengeWins)
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
              .multilineTextAlignment(.center)
          }
          .padding(.horizontal, 12)
          .padding(.vertical, 8)
          .contentShape(.rect(cornerRadius: Radius.xl, style: .continuous))
        }
        .buttonStyle(GlassesTileStyle(fill: .clear))
        .layoutCellControl("button")
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(CollectionCopy.challengeWins))
        .accessibilityValue(Text(trophy.count, format: .number))
        .frame(maxWidth: .infinity)
      }
    }
    .frame(maxWidth: .infinity)
  }
}

/// Every pair in the catalog's order, four to a row and six where the column is wide: the
/// learner's in color, the worn one ringed, the rest outlined.
private struct GlassesGrid: View {
  let pairs: [(pair: GlassesPair, item: CollectionPair)]
  let worn: GlassesPair
  let tap: (GlassesPair, _ owned: Bool) -> Void

  @State private var columns = 4

  var body: some View {
    LazyVGrid(
      columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: columns), spacing: 12
    ) {
      ForEach(pairs, id: \.pair) { pair, item in
        GlassesTile(pair: pair, owned: item.owned, worn: pair == worn) {
          tap(pair, item.owned)
        }
      }
    }
    .onGeometryChange(for: Int.self) {
      $0.size.width >= 560 ? 6 : 4
    } action: {
      columns = $0
    }
  }
}

/// Main's `WornMark`: the pair the buddy wears, an ink check in the tile's corner, never mistaken for
/// keyboard focus.
private struct WornMark: View {
  @ScaledMetric(relativeTo: .caption) private var size = 20.0

  var body: some View {
    Image(systemName: "checkmark")
      .font(.system(size: size * 0.5, weight: .bold))
      .foregroundStyle(Color(.background))
      .frame(width: size, height: size)
      .background(Color(.foreground), in: .circle)
      .padding(8)
      .accessibilityHidden(true)
  }
}

private struct GlassesTile: View {
  let pair: GlassesPair
  let owned: Bool
  let worn: Bool
  let action: () -> Void

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    Button(action: action) {
      Color.clear
        .aspectRatio(1, contentMode: .fit)
        .overlay {
          GeometryReader { proxy in
            GlassesMark(pair: pair, tone: owned ? .color : .outline)
              .frame(width: proxy.size.width * 0.6)
              .frame(maxWidth: .infinity, maxHeight: .infinity)
          }
        }
        .overlay {
          if worn {
            shape.strokeBorder(Color(.foreground), lineWidth: 2)
          } else if !owned {
            shape.strokeBorder(Color.input, style: StrokeStyle(lineWidth: 1, dash: [4, 3]))
          }
        }
        .overlay(alignment: .topTrailing) {
          if worn {
            WornMark()
          }
        }
        .contentShape(shape)
    }
    .buttonStyle(GlassesTileStyle(fill: owned ? .muted : .clear))
    .layoutCellControl("tile")
    .accessibilityLabel(
      owned
        ? pair.name
        : Text(
          "Preview \(pair.name)", tableName: "Buddy",
          comment:
            "A pair of the buddy's glasses not earned yet; tapping it shows the pair on the buddy and how to earn it. The argument is the pair's name."
        )
    )
    .accessibilityAddTraits(worn ? .isSelected : [])
  }
}

/// A tile that gives a little under the finger, on its fill.
private struct GlassesTileStyle: ButtonStyle {
  let fill: Color

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func makeBody(configuration: Configuration) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    configuration.label
      .background(
        configuration.isPressed && fill == .clear ? Color.muted.opacity(0.5) : fill, in: shape
      )
      .opacity(configuration.isPressed && reduceMotion ? 0.8 : 1)
      .scaleEffect(configuration.isPressed && !reduceMotion ? 0.97 : 1)
      .animation(.easeOut(duration: 0.15), value: configuration.isPressed)
  }
}
