import SwiftUI

/// What the learner is asking a map of and the request it sends, kept by the sheet or the page
/// above the box, so a resize or a fold keeps what they typed and added, and leaving ends the
/// request.
@MainActor
@Observable
final class MindMapMaker {
  enum Outcome {
    case made(id: String)
    case failed(MindMapMakeFailure)
  }

  /// Core's limit on a map's words: longer material goes in as an upload.
  static let wordsLimit = 2000

  var words: String
  /// What was added, a guest's refused files among them, which stay as chips and are never sent.
  var material: [AttachedSource] = []
  var draft = MaterialDraft()
  let making = VisitRequest<Outcome>()
  /// The ask sent and not answered for sure: the same words and material sent again keep its key,
  /// so a lost answer never makes two maps.
  @ObservationIgnored private var sent: MindMapAsk?

  /// Words already in the box, such as a request that made no map, to send again.
  init(words: String? = nil) {
    self.words = words ?? ""
  }

  var canMake: Bool {
    (!trimmed.isEmpty || !sentMaterial.isEmpty) && !draft.isAdding
  }

  /// How many of a guest's files are past their bounds.
  var overBoundCount: Int {
    material.count { $0.overBound != nil }
  }

  var failure: MindMapMakeFailure? {
    if case .failed(let failure)? = making.outcome { failure } else { nil }
  }

  func attach(_ source: AttachedSource) {
    material = material.filter { $0.id != source.id } + [source]
  }

  /// A guest's file past their bounds stays as a chip that says why.
  func refuse(_ source: AttachedSource) {
    material.append(source)
  }

  func make(with store: OwnMindMapsStore, then open: @escaping (String) -> Void) {
    guard canMake, !making.isRunning else {
      return
    }

    let words = trimmed.isEmpty ? nil : trimmed
    let ids = sentMaterial.map(\.id)
    let ask =
      sent.flatMap { $0.words == words && $0.sourceIds == ids ? $0 : nil }
      ?? MindMapAsk(words: words, sourceIds: ids)
    sent = ask

    making.run {
      switch await store.make(ask) {
      case .done(.made(let map)): .made(id: map.id)
      case .done(.refused(let failure)): .failed(failure)
      case .failed: .failed(.unreachable)
      case .obsolete: nil
      }
    } then: { [weak self] outcome in
      guard let self else {
        return
      }

      switch outcome {
      case .made(let id)?:
        self.words = ""
        material = []
        sent = nil
        open(id)
      case .failed(.materialUnavailable(let ids))?:
        sent = nil
        material = material.marking(unavailable: ids)
      case .failed(.refused)?:
        sent = nil
      case .failed(.unreachable)?, nil:
        break
      }
    }
  }

  /// What was typed and added stays; what was being sent or added shows nothing when it lands.
  func leave() {
    making.leave()
    draft.leave()
  }

  private var trimmed: String {
    words.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  private var sentMaterial: [AttachedSource] {
    material.filter { $0.overBound == nil }
  }
}

/// Main's maker box: "A mind map of" with the learner's words, the paperclip for a photo, a file or
/// pasted material, and "Make my map", then what was added and what stopped the map.
struct MindMapMakerBox: View {
  @Bindable var maker: MindMapMaker
  /// Opened to type, as "New map" is; the page's empty state waits for a tap.
  var focusesOnAppear = false
  let onMade: (String) -> Void

  @Environment(OwnMindMapsStore.self) private var store
  @Environment(AppRouter.self) private var router
  @FocusState private var isFocused: Bool

  var body: some View {
    Section {
      VStack(spacing: 8) {
        AccessibilityStack(alignment: .top, spacing: 8) {
          Text(
            "A mind map of", tableName: "MindMaps",
            comment: "The mind map maker box's label, before the learner's words"
          )
          .typeStyle(.lead.weight(.medium))
          .foregroundStyle(Color(.foreground))
          .accessibilityHidden(true)
          .onTapGesture { isFocused = true }

          MultilineTextField(
            text: $maker.words, limit: MindMapMaker.wordsLimit,
            prompt: Text(
              "photosynthesis", tableName: "MindMaps",
              comment:
                "The example in the mind map maker's box, after “A mind map of”: a school topic."),
            label: Text(
              "A mind map of", tableName: "MindMaps",
              comment: "The mind map maker box's label, before the learner's words"),
            onSubmit: make
          )
          .typeStyle(.lead)
          .lineLimit(1...6)
          .focused($isFocused)
          .submitLabel(.go)
        }

        HStack(alignment: .bottom, spacing: 4) {
          MaterialAttachMenu(draft: $maker.draft) {
            Paperclip(
              label: Text(
                "Add a file or a photo", tableName: "MindMaps",
                comment: "The mind map maker's paperclip: adds the learner's own file or photo"))
          } onAttached: { source in
            maker.attach(source)
          } onOverBound: { source in
            maker.refuse(source)
          }
          // Only the paperclip, not the box's row it's in, opens it.
          .menuStyle(.button)
          .buttonStyle(.borderless)
          .disabled(!maker.material.hasRoom)

          Spacer(minLength: 0)

          BusyButton(isBusy: maker.making.isRunning, action: make) {
            Text(
              "Make my map", tableName: "MindMaps",
              comment:
                "Sends the mind map maker box: makes a map of the learner's words or material")
          }
          .buttonStyle(.mainAction)
          .controlSize(.large)
          .disabled(!maker.canMake)
        }
      }
      .padding(12)
      .inputPanel(isFocused: isFocused)
      .onAppear {
        if focusesOnAppear {
          isFocused = true
        }
      }
      .layoutBlock(.card)
      .keepsOffFold()
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)

      GoalMaterialChips(material: $maker.material)

      // A guest's file past their bounds stays as its chip; an account takes it, and the words
      // they typed stay.
      if maker.overBoundCount > 0 {
        SentenceWithAction(
          AttributedString(
            localized: maker.overBoundCount == 1
              ? LocalizedStringResource(
                "to add it.", table: "MindMaps",
                comment:
                  "After the link “Create a free account”, under a file a visitor without one attached that's past what a visitor can add (more than one page, too much text or too big)."
              )
              : LocalizedStringResource(
                "to add them.", table: "MindMaps",
                comment:
                  "After the link “Create a free account”, under files a visitor without one attached that are past what a visitor can add (more than one page, too much text or too big)."
              )),
          action: String(localized: Self.createAccount), leads: true
        ) {
          router.present(.signIn)
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .listRowSeparator(.hidden)
      }
    }

    Section {
      MaterialAttachProgress(draft: $maker.draft) { source in
        maker.attach(source)
      } onOverBound: { source in
        maker.refuse(source)
      }
    }

    MaterialUnreadSection(material: maker.material)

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
      // `MaterialUnreadSection` names what's gone.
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

  private func make() {
    isFocused = false
    maker.make(with: store, then: onMade)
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
