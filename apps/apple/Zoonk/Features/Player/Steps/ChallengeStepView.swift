import SwiftUI

struct ChallengeStepView: View {
  let step: LessonStep
  let content: ChallengeContent
  let state: LessonPlayerState
  let select: @MainActor (LessonAnswer?) -> Void
  let team: [String]
  let part: LessonStepPart

  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.stacksContent) private var stacksContent
  @ScaledMetric(relativeTo: .subheadline) private var avatarSize = 36.0

  var body: some View {
    switch (state.challengeProgress, part) {
    case (.intro, .screen):
      VStack(alignment: .leading, spacing: 12) {
        LessonQuestionText(text: named(content.title))
        LessonRichText(named(content.mission))
          .typeStyle(.lessonText)
          .foregroundStyle(.mutedForeground)
      }
      ForEach(Array(content.panels.enumerated()), id: \.offset) { _, item in
        panel(item)
      }
    case (.deciding(let node, let figures, _), .screen):
      ForEach(Array(figures.enumerated()), id: \.offset) { _, item in
        compactPanel(item)
      }
      ForEach(Array(node.messages.enumerated()), id: \.offset) { _, item in
        message(item)
      }
      if let visual = node.visual {
        LessonVisualView(visual: visual, isQuestion: true)
      }
    case (.deciding(let node, _, let pick), .turn):
      QuestionTitle(text: named(node.prompt))
      LessonOptionList(
        options: node.choices.map {
          LessonOption(
            id: $0.id, text: named($0.text), isCorrect: $0.id == pick?.id && $0.verdict == .right)
        },
        selectedId: pick?.id, isChecked: state.reviewing, isLocked: state.reviewing,
        isGuess: pick?.verdict == .almost
      ) { choiceId in
        let confirmed = state.challengePicks(step.id).prefix((state.challengeScreen ?? 0) / 2)
        let picks = Array(confirmed) + (choiceId == pick?.id ? [] : [choiceId])
        select(picks.isEmpty ? nil : .challenge(choiceIds: picks))
      }
    case (.result(let choice, _), .screen):
      let pick = LessonRichText.typeset(named(choice.text))
      ShareRow(share: 0.85, edge: .trailing) {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Image(systemName: choice.tone.symbol)
            .fontWeight(.bold)
            .foregroundStyle(choice.tone.words)
            .accessibilityHidden(true)
          RichInlineText(pick)
        }
        .typeStyle(.reading)
        .learnerBubble()
        .accessibilityElement(children: .combine)
        .accessibilityLabel(
          Text(
            "You: \(pick.quoted(spoken: true, legibility: legibilityWeight))", tableName: "Player",
            comment: "VoiceOver: the learner's pick in a challenge"))
      }
      if let jump = choice.timeJump {
        timeJump(jump)
      }
      ForEach(Array(choice.replies.enumerated()), id: \.offset) { _, reply in
        message(reply)
      }
    case (.ended(let ending, let figures), .screen):
      ForEach(Array(figures.enumerated()), id: \.offset) { _, item in
        panel(item)
      }
      LessonTextBlocks(named(ending.outcome))
        .typeStyle(.lessonText)
    default: EmptyView()
    }
  }

  private func timeJump(_ jump: ChallengeContent.Choice.TimeJump) -> some View {
    VStack(spacing: 12) {
      HStack(spacing: 12) {
        VStack { Divider() }
        Label(named(jump.label), systemImage: "calendar.badge.clock")
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)
          .layoutPriority(1)
        VStack { Divider() }
      }

      if let panel = jump.panel {
        self.panel(
          panel,
          showsTitle: panel.title?.trimmingCharacters(in: .whitespaces)
            != jump.label.trimmingCharacters(in: .whitespaces))
      }
    }
  }

  private func compactPanel(_ panel: ChallengeContent.Panel) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      if let title = panel.title {
        Text(named(title))
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(.mutedForeground)
      }

      VStack(spacing: 4) {
        ForEach(Array(panel.metrics.enumerated()), id: \.offset) { _, metric in
          AccessibilityStack(alignment: .firstTextBaseline, spacing: 16, stackedSpacing: 2) {
            Text(named(metric.label))
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
              .frame(maxWidth: .infinity, alignment: .leading)
            metricValue(metric.value, compact: true)
              .multilineTextAlignment(stacksContent ? .leading : .trailing)
          }
          .accessibilityElement(children: .combine)
        }
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .panel()
  }

  private func metricValue(_ value: String, compact: Bool = false) -> some View {
    let isFigure =
      value.wholeMatch(
        of: /(?:[^\p{N}\s]{1,3}\s?)?[+−-]?\p{N}[\p{N}.,\s]*(?:%|\s?\p{L}{1,3})?/) != nil
    let style: TypeStyle = isFigure ? .readout : .body.weight(.semibold)
    return Text(isFigure ? value.replacing(" ", with: "\u{00A0}") : value)
      .typeStyle(compact ? .reading.weight(.semibold).monospacedDigit() : style)
      .layoutPriority(compact && isFigure ? 1 : 0)
  }

  private func panel(_ panel: ChallengeContent.Panel, showsTitle: Bool = true) -> some View {
    let columns = stacksContent || panel.metrics.count < 2 ? 1 : 2

    return VStack(alignment: .leading, spacing: 12) {
      if showsTitle, let title = panel.title {
        Text(named(title))
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(.mutedForeground)
      }

      LazyVGrid(
        columns: Array(
          repeating: GridItem(.flexible(), spacing: 16, alignment: .topLeading), count: columns),
        alignment: .leading, spacing: 16
      ) {
        ForEach(Array(panel.metrics.enumerated()), id: \.offset) { _, metric in
          VStack(alignment: .leading, spacing: 2) {
            Text(named(metric.label))
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
            metricValue(metric.value)
            if let note = metric.note {
              Text(named(note))
                .typeStyle(.meta)
                .foregroundStyle(.mutedForeground)
            }
          }
          .accessibilityElement(children: .combine)
        }
      }

      if let note = panel.note {
        LessonRichText(named(note))
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .panel()
  }

  private func message(_ message: ChallengeContent.Message) -> some View {
    let slot = content.team.first { $0.id == message.from }
    let name = content.name(for: message.from, names: team)

    return AccessibilityStack(alignment: .top, spacing: 12, stackedSpacing: 8) {
      avatar(name, slot: slot)

      VStack(alignment: .leading, spacing: 2) {
        speaker(name, role: slot.flatMap { $0.role == name ? nil : named($0.role) })
          .typeStyle(.body)
        LessonRichText(named(message.text))
          .typeStyle(.lessonContext)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .combine)
  }

  private func avatar(_ name: String, slot: ChallengeContent.TeamSlot?) -> some View {
    let isAI = slot?.ai == true

    return Group {
      if isAI {
        Image(systemName: "sparkles")
      } else {
        Text(name.prefix(1).uppercased())
      }
    }
    .typeStyle(.body.weight(.semibold))
    .foregroundStyle(isAI ? Color(.primaryForeground) : Color(.foreground))
    .frame(width: avatarSize, height: avatarSize)
    .background(isAI ? Color(.primary) : Color.muted, in: .circle)
    .accessibilityHidden(true)
  }

  private func speaker(_ name: String, role: String?) -> Text {
    let name = Text(name).typeWeight(.semibold, legibility: legibilityWeight)

    if let role {
      return Text("\(name)\(Text(verbatim: "\u{00A0}· \(role)").foregroundStyle(.mutedForeground))")
    }

    return name
  }

  private func named(_ text: String) -> String {
    content.named(text, names: team)
  }
}

extension ChallengeContent {
  fileprivate func name(for slotId: String, names: [String]) -> String {
    let people = team.filter { !$0.ai }
    if let index = people.firstIndex(where: { $0.id == slotId }), index < names.count {
      return names[index]
    }
    return team.first { $0.id == slotId }?.role ?? slotId
  }

  func named(_ text: String, names: [String]) -> String {
    text.replacing(/\{\{([\w-]+)\}\}/) { name(for: String($0.output.1), names: names) }
  }
}

extension ChallengeContent.Choice {
  var tone: VerdictTone {
    switch quality {
    case .strong: .right
    case .fair: .almost
    case .weak: .wrong
    }
  }
}
