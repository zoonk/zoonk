import SwiftUI

struct TutorTurnView: View {
  let turn: TutorTurn
  let conversation: TutorConversation
  let decisions: TutorPlanDecisions
  let buddyName: String
  let isPage: Bool
  /// "About …" above the question, where its topic changes.
  let showsTopic: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      question

      HStack(alignment: .top, spacing: 12) {
        if !isPage { TutorAvatar() }
        response
          .padding(.top, isPage ? 0 : 4)
      }
    }
    .announcesStatus(finished)
    .announcesStatus(remembered)
  }

  private var response: some View {
    VStack(alignment: .leading, spacing: 12) {
      answer

      // A card comes with the words that say it, never alone under "Thinking…".
      if turn.showsCards {
        let changeOwnsPlan = turn.teachingChange?.reach.contains(.plan) == true

        if let teaching = turn.teachingChange {
          TutorTeachingCard(
            change: teaching, figure: turn.figure, plan: changeOwnsPlan ? turn.planChange : nil,
            lessonId: conversation.scope.lessonId, decisions: decisions
          ) { decision in
            await conversation.decide(teaching, in: turn.id, as: decision)
          }
        } else if let figure = turn.figure {
          TutorFigureView(figure: figure)
        }

        if !changeOwnsPlan, let change = turn.planChange {
          TutorPlanChangeCard(
            change: change, lessonId: conversation.scope.lessonId, decisions: decisions
          ) { decision in
            await conversation.decide(change, in: turn.id, decision: decision)
          }
        }

        if let offer = turn.toolOffer {
          TutorToolOfferCard(offer: offer, turnID: turn.id, decisions: decisions)
        }
      }

      if let changes = conversation.memoryChanges[turn.id], !changes.isEmpty {
        TutorMemoryUpdate(changes: changes, turnID: turn.id, conversation: conversation)
      }
    }
  }

  /// Main's conversation log reads an answer once it's written, never word by word.
  private var finished: String? {
    let answer = turn.answer.map {
      TutorAnswerText.said(
        TutorAnswerBlock.blocks(of: $0, linksEnabled: false), buddyName: buddyName)
    }

    switch turn.status {
    case .completed:
      return answer ?? Self.noAnswer
    case .failed:
      // A failure from this visit, other than a limit, is a `FailureLine` that reads itself out.
      let readsItself = conversation.answerFailures[turn.id]?.isLimit == false
      let lines = [answer, readsItself ? nil : failureLine].compactMap(\.self)
      return lines.isEmpty ? nil : lines.joinedSentences()
    case .pending, .running:
      return nil
    }
  }

  /// Apart from the answer, so undoing it doesn't read the answer again.
  private var remembered: String? {
    guard turn.status == .completed, let changes = conversation.memoryChanges[turn.id],
      !changes.isEmpty
    else {
      return nil
    }

    return TutorMemoryUpdate.said(changes)
  }

  private var question: some View {
    VStack(alignment: .trailing, spacing: 4) {
      if !isPage, showsTopic {
        turn.about.label(in: conversation.scope)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }

      LearnerBubble(words: turn.question)
    }
    .frame(maxWidth: .infinity, alignment: .trailing)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(
      Text(
        "You: \(turn.question)", tableName: "Tutor",
        comment: "VoiceOver: the learner's question to the buddy"))
  }

  @ViewBuilder
  private var answer: some View {
    let isStreamingHere = conversation.answeringID == turn.id || conversation.asking?.id == turn.id
    let failure = conversation.answerFailures[turn.id]

    switch turn.status {
    case .pending where !isStreamingHere:
      Button {
        Task { await conversation.retryAnswer(turn.id) }
      } label: {
        Text(
          "Get answer", tableName: "Tutor")
      }
      .buttonStyle(.outline)
      .disabled(!conversation.canRetry(turn.id))
    case .failed:
      // Once a limit's day has come, asking for the answer again is the way on.
      OpeningClock(availableAt: failure?.liftsAt) { now in
        let opened = failure?.isLifted(at: now) == true

        VStack(alignment: .leading, spacing: 12) {
          if let text = turn.answer {
            TutorAnswerText(text: text, linksEnabled: false, buddyName: buddyName)
              .typeStyle(words)
          }

          if let failure, failure.isLimit {
            // The limit stopped it, never a failure: once its day has come it asks again.
            Text(failureLine)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)

            if opened {
              TutorRemedyButton(failure: .failed) {
                Task { await conversation.retryAnswer(turn.id) }
              }
              .disabled(!conversation.canRetry(turn.id))
            }
          } else {
            if failure != nil {
              FailureLine(message: failureLine, reports: failure == .failed ? .line : nil)
                .typeStyle(.body)
            } else {
              // An answer that failed before this visit is part of the thread, not news to announce.
              Text(failureLine)
                .typeStyle(.body)
                .foregroundStyle(.destructiveText)
            }

            TutorRemedyButton(failure: failure ?? .failed) {
              Task { await conversation.retryAnswer(turn.id) }
            }
            .disabled(!conversation.canRetry(turn.id))
          }
        }
      }
    default:
      if let text = turn.answer {
        VStack(alignment: .leading, spacing: 12) {
          TutorAnswerText(
            text: text, linksEnabled: turn.linksVerified && turn.status == .completed,
            buddyName: buddyName
          )
          .typeStyle(words)

          if turn.status == .running && !isStreamingHere {
            checkAgain
          }
        }
      } else if turn.status == .completed {
        Text(Self.noAnswer)
          .typeStyle(words)
          .foregroundStyle(.mutedForeground)
      } else {
        VStack(alignment: .leading, spacing: 12) {
          Text(
            "Thinking…", tableName: "Tutor",
            comment:
              "The study buddy is writing its answer; it speaks as \"I\"."
          )
          .typeStyle(words)
          .foregroundStyle(.mutedForeground)
          .accessibilityAddTraits(.updatesFrequently)

          if turn.status == .running && !isStreamingHere {
            checkAgain
          }
        }
      }
    }
  }

  private var words: TypeStyle {
    isPage ? .message : .body
  }

  private var checkAgain: some View {
    Button {
      Task { await conversation.checkAgain(turn.id) }
    } label: {
      Label {
        Text(
          "Check again", tableName: "Tutor")
      } icon: {
        Image(systemName: "arrow.clockwise")
      }
    }
    .buttonStyle(.outline)
    .disabled(conversation.answeringID != nil)
  }

  private var failureLine: String {
    guard let failure = conversation.answerFailures[turn.id] else {
      return Self.unfinished
    }

    switch failure {
    case .signUpRequired, .slowDown, .limit:
      return String(
        localized: "This one wasn’t answered.", table: "Tutor")
    case .signedOut, .plusRequired, .gone:
      return failure.message
    case .invalid, .conflict, .failed:
      return Self.unfinished
    }
  }

  private static let unfinished = String(
    localized: "We couldn’t finish this answer.", table: "Tutor")

  private static let noAnswer = String(
    localized: "No answer available.", table: "Tutor")
}

/// Its links open only once the server checked them, so an answer still streaming reads without
/// links.
struct TutorAnswerText: View {
  @Environment(AppRouter.self) private var router
  @ScaledMetric private var listIndent = 20.0
  @State private var blockOpen = VisitRequest<MutationResult<StudyDestination>>()

  let text: String
  let linksEnabled: Bool
  /// VoiceOver says it before the answer; nil where every answer is the buddy's.
  let buddyName: String?

  var body: some View {
    let blocks = TutorAnswerBlock.blocks(of: text, linksEnabled: linksEnabled)

    VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(blocks) { block in
          blockView(block)
            .padding(.top, block.id == 0 ? 0 : block.followsListItem ? 6 : 12)
        }
      }
      .textSelection(.enabled)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.openURL, OpenURLAction(handler: open))
      .accessibilityElement(children: .combine)
      .accessibilityLabel(Text(verbatim: Self.said(blocks, buddyName: buddyName)))

      if case .failed = blockOpen.outcome {
        FailureLine(message: .blockOpenFailed)
          .typeStyle(.body)
      }

      if case .done(.changed) = blockOpen.outcome {
        Text(.blockClosed)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    }
    .onVisitEnd { blockOpen.leave() }
  }

  static func said(_ blocks: [TutorAnswerBlock], buddyName: String?) -> String {
    let answer = blocks.map(\.text.said).joined(separator: "\n")
    return buddyName.map { "\($0): \(answer)" } ?? answer
  }

  @ViewBuilder
  private func blockView(_ block: TutorAnswerBlock) -> some View {
    switch block.kind {
    case .paragraph:
      RichInlineText(block.text)
        .padding(.leading, continuationIndent(block))
    case .formula:
      DisplayFormula(inline: block.text)
        .padding(.leading, continuationIndent(block))
    case .heading:
      RichInlineText(block.text)
        .typeStyle(.body.weight(.semibold))
        .accessibilityAddTraits(.isHeader)
    case .code(let language):
      CodeBlock(code: String(block.text.text.characters), language: language)
    case .listItem(let marker):
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Text(verbatim: marker)
          .monospacedDigit()
        RichInlineText(block.text)
      }
      .padding(.leading, CGFloat(block.depth) * listIndent)
    }
  }

  private func continuationIndent(_ block: TutorAnswerBlock) -> CGFloat {
    block.listID == nil ? 0 : CGFloat(block.depth + 1) * listIndent
  }

  /// The buddy links the app's pages by their path on main (`/session?block=…`, `/mistakes`).
  private func open(_ url: URL) -> OpenURLAction.Result {
    guard url.scheme == nil else {
      return LinkOpening.open(url)
    }

    guard let page = URL(string: url.relativeString, relativeTo: Self.mainOrigin)?.absoluteURL
    else {
      return .discarded
    }

    guard case .block(let blockID) = AppLink(url: page) else {
      return router.open(url: page) ? .handled : .discarded
    }

    open(blockID: blockID)
    return .handled
  }

  /// One at a time, so two opens never race. An answer that leaves the screen takes its open with
  /// it, so nothing is said over what the learner went to.
  private func open(blockID: String) {
    guard !blockOpen.isRunning else { return }

    blockOpen.run {
      await router.openAnswerLink(blockID: blockID)
    } then: { result in
      if case .done(.changed) = result {
        announcePolitely(String(localized: .blockClosed))
      }
    }
  }

  /// Any of main's origins: the app reads only a link's path.
  private static let mainOrigin = URL(string: "https://www.zoonk.com")
}

extension LocalizedStringResource {
  fileprivate static var blockOpenFailed: LocalizedStringResource {
    LocalizedStringResource(
      "We couldn’t open this step. Try again.", table: "Tutor")
  }

  fileprivate static var blockClosed: LocalizedStringResource {
    LocalizedStringResource(
      "This step isn’t available anymore.", table: "Tutor",
      comment:
        "Under a buddy answer whose link to a step of the day no longer opens: the step was done, skipped or taken off the plan since"
    )
  }
}

struct TutorAnswerBlock: Identifiable {
  enum Kind: Equatable {
    case paragraph
    case heading
    /// A fenced block, its language the fence's first word; one still streaming runs to the end.
    case code(language: String?)
    case listItem(marker: String)
    case formula
  }

  let id: Int
  let kind: Kind
  /// How many lists the block sits inside, beyond the first.
  let depth: Int
  let listID: Int?
  let followsListItem: Bool
  let text: RichInline

  /// Links are underlined, as main draws them, since the ink tint alone doesn't mark them.
  static func blocks(of markdown: String, linksEnabled: Bool) -> [TutorAnswerBlock] {
    guard let answer = TutorFormula.parse(markdown) else {
      return [
        TutorAnswerBlock(
          id: 0, kind: .paragraph, depth: 0, listID: nil, followsListItem: false,
          text: RichInline(text: AttributedString(markdown)))
      ]
    }

    var parsed = answer.text
    let formulas = answer.formulas

    if !linksEnabled {
      parsed.link = nil
    }

    var blocks: [TutorAnswerBlock] = []

    for (intent, range) in parsed.runs[\.presentationIntent] {
      // Innermost first: a list item's paragraph, the item, its list, and any lists around it.
      let components = intent?.components ?? []
      let lists = components.filter { $0.kind == .orderedList || $0.kind == .unorderedList }
      var text = AttributedString(parsed[range])
      text.presentationIntent = nil

      let kind =
        components.lazy.compactMap { component -> Kind? in
          switch component.kind {
          case .listItem(let ordinal):
            .listItem(marker: lists.first?.kind == .orderedList ? "\(ordinal)." : "•")
          case .header: .heading
          case .codeBlock(let hint):
            .code(language: hint?.split(whereSeparator: \.isWhitespace).first?.lowercased())
          default: nil
          }
        }.first ?? .paragraph

      if case .code = kind {
        while text.characters.last == "\n" {
          text.characters.removeLast()
        }
      }

      let listID = lists.last?.identity
      let pieces =
        if case .code = kind { [Piece(text: RichInline(text: text))] } else {
          split(text, at: formulas)
        }

      for (index, piece) in pieces.enumerated() {
        blocks.append(
          TutorAnswerBlock(
            id: blocks.count,
            kind: index == 0 && kind != .paragraph ? kind : piece.isFormula ? .formula : .paragraph,
            depth: max(lists.count - 1, 0), listID: listID,
            followsListItem: listID != nil && blocks.last?.listID == listID, text: piece.text))
      }
    }

    return blocks
  }

  private struct Piece {
    var isFormula = false
    let text: RichInline
  }

  private static func split(_ text: AttributedString, at formulas: [TutorFormula]) -> [Piece] {
    var pieces: [Piece] = []
    var line = RichInline(text: AttributedString())
    var rest = text[text.startIndex...]

    func endLine() {
      var text = line.text

      while text.characters.first?.isWhitespace == true {
        text.characters.removeFirst()
      }

      while text.characters.last?.isWhitespace == true {
        text.characters.removeLast()
      }

      if !text.characters.isEmpty {
        pieces.append(
          Piece(
            text: RichInline(
              text: text, spoken: line.spoken?.trimmingCharacters(in: .whitespacesAndNewlines))))
      }

      line = RichInline(text: AttributedString())
    }

    while let open = rest.characters.firstIndex(of: TutorFormula.placeholderStart),
      let close = rest.characters[open...].firstIndex(of: TutorFormula.placeholderEnd),
      let index = Int(String(rest.characters[rest.characters.index(after: open)..<close])),
      formulas.indices.contains(index)
    {
      line += RichInline(text: AttributedString(rest[..<open]))
      let formula = formulas[index]
      let math = LessonMath.typeset(formula.latex)

      if formula.display || FormulaMark.hasStackedWords(in: math.text) {
        endLine()
        pieces.append(Piece(isFormula: true, text: math))
      } else {
        line += math
      }

      rest = rest[rest.characters.index(after: close)...]
    }

    line += RichInline(text: AttributedString(rest))
    endLine()
    return pieces
  }
}
