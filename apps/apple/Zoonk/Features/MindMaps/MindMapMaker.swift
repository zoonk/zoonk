import SwiftUI

/// What the learner is asking a map of and the request it sends, kept by the sheet or the page
/// above the box, so a resize or a fold keeps what they typed and added, and leaving ends the
/// request.
@MainActor
@Observable
final class MindMapMaker {
  var words: String
  /// The learner's own material, the goal box's way; a guest's too, and theirs past a guest's
  /// bounds stays as a chip that says why and is never sent.
  let composer = MaterialComposer(guestsAttach: true)
  private(set) var failure: MindMapMakeFailure?
  /// The ask sent and not answered for sure: the same words and material sent again keep its key,
  /// so a lost answer never makes two maps.
  @ObservationIgnored private var sent: MindMapAsk?

  /// Words already in the box, such as a request that made no map, to send again.
  init(words: String? = nil) {
    self.words = words ?? ""
  }

  var canMake: Bool {
    !trimmed.isEmpty || composer.items.contains { $0.overBound == nil }
  }

  var isMaking: Bool { composer.isSending }

  /// Sends once every piece of material is added; what failed to add says why under the box and
  /// sends nothing.
  func make(
    with store: OwnMindMapsStore, onboarding: OnboardingStore,
    then open: @escaping (String) -> Void
  ) {
    guard canMake, !composer.isSending else {
      return
    }

    failure = nil
    let words = trimmed

    composer.send(words: words, onboarding: onboarding) { [weak self] sources in
      await self?.ask(words: words, sources: sources, store: store, then: open)
    }
  }

  /// What was typed and added stays; what was being sent or added shows nothing when it lands.
  func leave() {
    composer.leave()
    failure = nil
  }

  private func ask(
    words: String, sources: [AttachedSource], store: OwnMindMapsStore,
    then open: (String) -> Void
  ) async {
    let words = words.isEmpty ? nil : words
    let ids = sources.map(\.id)
    let ask =
      sent.flatMap { $0.words == words && $0.sourceIds == ids ? $0 : nil }
      ?? MindMapAsk(words: words, sourceIds: ids)
    sent = ask

    let result = await store.make(ask)

    guard !Task.isCancelled else {
      return
    }

    switch result {
    case .done(.made(let map)):
      self.words = ""
      composer.clear()
      sent = nil
      open(map.id)
    case .done(.refused(.materialUnavailable(let ids))):
      sent = nil
      composer.items = composer.items.marking(unavailable: ids)
      failure = .materialUnavailable(ids)
    case .done(.refused(let refusal)):
      sent = nil
      failure = refusal
    case .failed:
      failure = .unreachable
    case .obsolete:
      break
    }
  }

  private var trimmed: String {
    words.trimmingCharacters(in: .whitespacesAndNewlines)
  }
}

/// Main's maker box: the goal box's composer with the maker's words, "A mind map of" before what's
/// typed, the paperclip and "Make my map", then what's said of the material and what stopped the
/// map.
struct MindMapMakerBox: View {
  @Bindable var maker: MindMapMaker
  /// Opened to type, as "New map" is; the page's empty state waits for a tap.
  var focusesOnAppear = false
  let onMade: (String) -> Void

  @Environment(OwnMindMapsStore.self) private var store
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(AppRouter.self) private var router

  var body: some View {
    Section {
      MaterialBox(
        words: $maker.words, composer: maker.composer,
        lead: Text(
          "A mind map of", tableName: "MindMaps",
          comment: "The mind map maker box's label, before the learner's words"),
        prompt: Text(
          "photosynthesis", tableName: "MindMaps",
          comment:
            "The example in the mind map maker's box, after “A mind map of”: a school topic."),
        label: Text(
          "A mind map of", tableName: "MindMaps",
          comment: "The mind map maker box's label, before the learner's words"),
        isReadOnly: maker.isMaking,
        onSubmit: make
      ) {
        BusyButton(isBusy: maker.isMaking, action: make) {
          Text(
            "Make my map", tableName: "MindMaps",
            comment:
              "Sends the mind map maker box: makes a map of the learner's words or material")
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
      }
      .onAppear {
        if focusesOnAppear {
          maker.composer.focus = .words
        }
      }
      .layoutBlock(.card)
      .keepsOffFold()
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)

      MaterialBoxNotes(composer: maker.composer)
        .listRowSeparator(.hidden)
        .listRowInsets(.top, 4)
    }

    if let failure = maker.failure {
      Section {
        failureView(failure)
      }
    }
  }

  @ViewBuilder
  private func failureView(_ failure: MindMapMakeFailure) -> some View {
    switch failure {
    case .refused(let limit) where limit.limit == .signUpRequired:
      SentenceWithAction(
        AttributedString(
          localized: LocalizedStringResource(
            "to make more maps.", table: "MindMaps",
            comment:
              "After the link “Create a free account”, when a visitor without one asks for another new mind map."
          )),
        action: String(localized: Self.createAccount), leads: true
      ) {
        router.present(.signIn)
      }
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
    case .refused(let limit):
      LimitNotice(
        limit: limit.limit,
        words: LimitWords(
          title: LocalizedStringResource(
            "No more new mind maps for now.", table: "MindMaps",
            comment: "Under the mind map maker box when the learner can't make another map yet")))
    case .materialUnavailable:
      // The notes under the box name what's gone.
      EmptyView()
    case .unreachable:
      FailureLine(
        message: AttributedString(
          localized: LocalizedStringResource(
            "We couldn't start your map. Try again.", table: "MindMaps",
            comment: "Under the mind map maker box when the request didn't reach the server")))
    }
  }

  static var createAccount: LocalizedStringResource {
    LocalizedStringResource(
      "Create a free account", table: "MindMaps",
      comment: "Opens sign-up from a mind map's ask for an account")
  }

  /// Pressed with nothing to make a map of, it puts the caret in the words, as main's does.
  private func make() {
    guard maker.canMake else {
      maker.composer.focus = .words
      return
    }

    maker.make(with: store, onboarding: onboarding, then: onMade)
  }
}

/// "New map": the maker box over the page, which opens the map at its address once it's asked for.
struct MindMapMakerSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @State private var maker = MindMapMaker()

  var body: some View {
    NavigationStack {
      ZoonkList {
        MindMapMakerBox(maker: maker, focusesOnAppear: true) { id in
          router.sheet = nil
          router.open(.ownMindMap(id: id))
        }
      }
      .navigationTitle(
        Text("New map", tableName: "MindMaps", comment: "Title of the sheet that makes a mind map")
      )
      .toolbarTitleDisplayMode(.inline)
      .toolbar {
        // A box the learner types into closes with Cancel, since closing loses what they typed.
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .cancel) {
            dismiss()
          } label: {
            Text("Cancel", tableName: "MindMaps", comment: "Closes the mind map maker sheet")
          }
        }
      }
    }
    .onDisappear { maker.leave() }
  }
}
