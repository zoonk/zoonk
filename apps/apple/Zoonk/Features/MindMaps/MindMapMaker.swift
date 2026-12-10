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

  var words = ""
  var material: [AttachedSource] = []
  var draft = MaterialDraft()
  let making = VisitRequest<Outcome>()
  /// The ask sent and not answered for sure: the same words and material sent again keep its key,
  /// so a lost answer never makes two maps.
  @ObservationIgnored private var sent: MindMapAsk?

  var canMake: Bool {
    (!trimmed.isEmpty || !material.isEmpty) && !draft.isAdding
  }

  var failure: MindMapMakeFailure? {
    if case .failed(let failure)? = making.outcome { failure } else { nil }
  }

  func attach(_ source: AttachedSource) {
    material = material.filter { $0.id != source.id } + [source]
  }

  func make(with store: OwnMindMapsStore, then open: @escaping (String) -> Void) {
    guard canMake, !making.isRunning else {
      return
    }

    let words = trimmed.isEmpty ? nil : trimmed
    let ids = material.map(\.id)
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
}

/// Main's maker box: "A mind map of" with the learner's words, the paperclip for a photo, a file or
/// pasted material, and "Make my map", then what was added and what stopped the map.
struct MindMapMakerBox: View {
  @Bindable var maker: MindMapMaker
  /// Opened to type, as "New map" is; the page's empty state waits for a tap.
  var focusesOnAppear = false
  let onMade: (String) -> Void

  @Environment(OwnMindMapsStore.self) private var store
  @Environment(LearnerSummaryStore.self) private var learner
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
              "a topic or your notes", tableName: "MindMaps",
              comment: "Example topics in the empty mind map maker box"),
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
            Paperclip()
          } onAttached: { source in
            maker.attach(source)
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
    }

    Section {
      MaterialAttachProgress(draft: $maker.draft) { source in
        maker.attach(source)
      }

      // A guest's file past their bounds keeps the box as it was; an account takes it.
      if maker.draft.error != nil, isGuest {
        signUp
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
    case .refused(let limit):
      LimitNotice(limit: limit.limit, words: limit.words(now:))
    case .materialUnavailable:
      // `MaterialUnreadSection` names what's gone.
      EmptyView()
    case .unreachable:
      FailureLine(
        message: AttributedString(
          localized: LocalizedStringResource(
            "We couldn't make your map. Try again in a moment.", table: "MindMaps",
            comment: "Under the mind map maker box when the request didn't reach the server")))
    }
  }

  private var signUp: some View {
    Button {
      router.present(.signIn)
    } label: {
      Text(
        "Create a free account", tableName: "MindMaps",
        comment: "Opens sign-up from a mind map's ask for an account")
    }
    .buttonStyle(.outline)
  }

  private var isGuest: Bool {
    learner.summary.value?.identity.isAnonymous ?? false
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
