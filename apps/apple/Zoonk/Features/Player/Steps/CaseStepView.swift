import SwiftUI

/// A chapter case: the team's names fill `{{slotId}}`.
struct CaseStepView: View {
  static let decisionVisualId = "challenge-decision-visual"

  private struct StartingFiguresID: Hashable {
    let node: String
  }

  let step: LessonStep
  let content: ChapterCase
  let state: LessonPlayerState
  let select: @MainActor (LessonAnswer?) -> Void
  var team: [String] = []
  let part: LessonStepPart

  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.stacksContent) private var stacksContent

  @ScaledMetric(relativeTo: .subheadline) private var avatarSize = 36.0

  var body: some View {
    let progress = CaseProgress(
      content: content, picks: state.simulationChoices(step.id),
      shown: state.revealed[step.id] ?? 0)

    switch (progress, part) {
    case (.intro, .screen):
      intro
    case (.intro, .turn):
      EmptyView()
    case (.deciding(_, let confirmed, let steps, _), .screen),
      (.ended(_, let confirmed, let steps), .screen):
      played(steps, confirmed: confirmed, upcoming: upcoming(progress))
    case (.deciding(let beat, let confirmed, _, let pending), .turn):
      LessonQuestionText(text: named(beat.prompt))
      if !content.panels.isEmpty {
        startingFigures.id(StartingFiguresID(node: beat.id))
      }
      LessonOptionList(
        options: beat.moves.map { LessonOption(id: $0.id, text: named($0.label)) },
        selectedId: pending,
        isChecked: false,
        isLocked: state.phase != .playing
      ) { moveId in
        let choice = SituationChoice(beat: beat.id, move: moveId)
        select(.simulation(choices: confirmed + [choice], optionId: nil))
      }
    case (.ended(let outcome, _, let steps), .turn):
      if state.currentResult != nil {
        debrief(outcome: outcome, steps: steps)
      } else {
        self.outcome(outcome)
      }
    }
  }

  private var intro: some View {
    VStack(alignment: .leading, spacing: 16) {
      Chip(
        content.variant == .whatIf
          ? Text(
            "What if · \(named(content.setting))", tableName: "Player")
          : Text(
            "Challenge\u{00A0}· \(named(content.setting))", tableName: "Player",
            comment: "Above a challenge's title"),
        systemImage: "target")

      LessonQuestionText(text: named(content.title))

      VStack(alignment: .leading, spacing: 8) {
        panelLabel(
          Text("Your mission", tableName: "Player")
        )
        .accessibilityAddTraits(.isHeader)
        LessonRichText(named(content.mission))
          .typeStyle(.section.weight(.regular))

        if let deadline = content.deadline {
          Label(named(deadline), systemImage: "clock")
            .foregroundStyle(.mutedForeground)
        }
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .panel()

      openingPanels

      SectionLabel(
        Text("Your team", tableName: "Player"))

      ForEach(Array(content.team.enumerated()), id: \.offset) { _, slot in
        let name = name(for: slot.id)

        AccessibilityStack(spacing: 10, stackedSpacing: 8) {
          avatar(name, slot: slot)

          VStack(alignment: .leading) {
            Text(name)
              .typeStyle(.body.weight(.semibold))

            if !slot.ai, name != slot.role {
              Text(named(slot.role))
                .typeStyle(.note)
                .foregroundStyle(.mutedForeground)
            }
          }
        }
        .accessibilityElement(children: .combine)
      }
    }
  }

  private var openingPanels: some View {
    ForEach(Array(content.panels.enumerated()), id: \.offset) { _, panel in
      self.panel(panel)
    }
  }

  private var startingFigures: some View {
    DisclosureGroup {
      VStack(alignment: .leading, spacing: 16) {
        openingPanels
      }
      .padding(.top, 8)
    } label: {
      Label {
        Text(
          "Starting figures", tableName: "Player",
          comment: "Opens the figures shown at the start of a challenge.")
      } icon: {
        Image(systemName: "doc.text")
      }
    }
  }

  /// One view while deciding and once ended, so what the last decision brings is read out too.
  private func played(
    _ steps: [CaseStep], confirmed: [SituationChoice], upcoming: ChapterCase.Beat?
  )
    -> some View
  {
    VStack(alignment: .leading, spacing: 20) {
      meters(confirmed)
      conversation(steps, confirmed: confirmed)

      if let upcoming {
        ForEach(Array(upcoming.messages.enumerated()), id: \.offset) { _, message in
          self.message(message)
        }

        if let visual = upcoming.visual {
          LessonVisualView(visual: visual, isQuestion: true)
            .id(Self.decisionVisualId)
        }
      }
    }
    .onChange(of: steps.count) { previous, count in
      if count > previous, let line = newest(steps, confirmed: confirmed, upcoming: upcoming) {
        announcePolitely(line)
      }
    }
  }

  private func upcoming(_ progress: CaseProgress) -> ChapterCase.Beat? {
    guard case .deciding(let beat, _, _, _) = progress else {
      return nil
    }

    return beat
  }

  /// Main's meters and conversation log read what a decision brings, in the order it shows: once
  /// per decision, even one that brings the same as the last.
  private func newest(
    _ steps: [CaseStep], confirmed: [SituationChoice], upcoming: ChapterCase.Beat?
  )
    -> String?
  {
    guard let latest = steps.last else {
      return nil
    }

    let moved = CasePath.meters(content, choices: confirmed).filter { $0.change != 0 }.map {
      "\(named($0.meter.label)) \(Self.moveWords($0.change))"
    }
    let jump =
      latest.move.timeJump.map {
        [([named($0.label)] + ($0.panel.map(panelLines) ?? [])).joined(separator: "\n")]
      } ?? []
    let lines =
      latest.move.replies.map(said) + jump + (upcoming?.messages ?? []).map(said)
      + [upcoming?.visual?.title].compactMap(\.self)

    let parts = [
      moved.isEmpty ? nil : moved.formatted(.list(type: .and)),
      lines.isEmpty ? nil : lines.joinedSentences(),
    ].compactMap(\.self)

    return parts.isEmpty ? nil : parts.joined(separator: "\n")
  }

  /// In the order main and Android read a panel, with the team's names filled in everywhere but a
  /// metric's value, as they do.
  private func panelLines(_ panel: ChapterCase.Panel) -> [String] {
    [panel.title.map(named)].compactMap(\.self)
      + panel.metrics.flatMap {
        [named($0.label), $0.value] + [$0.note.map(named)].compactMap(\.self)
      }
      + [panel.note.map(named)].compactMap(\.self)
  }

  private func said(_ message: ChapterCase.Message) -> String {
    String(
      localized:
        "\(name(for: message.from)): \(LessonRichText.typeset(named(message.text)).said)",
      table: "Player", comment: "VoiceOver: who said a message in a challenge, then what they said")
  }

  @ViewBuilder
  private func meters(_ confirmed: [SituationChoice]) -> some View {
    if !content.meters.isEmpty {
      VStack(alignment: .leading, spacing: 12) {
        ForEach(CasePath.meters(content, choices: confirmed), id: \.meter.id) { meter in
          VStack(alignment: .leading, spacing: 6) {
            AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 2) {
              Text(named(meter.meter.label))
                .frame(maxWidth: .infinity, alignment: .leading)

              FlowLayout(spacing: 6, alignment: .firstTextBaseline, rowSpacing: 2) {
                Text(meter.value, format: .number)
                if !confirmed.isEmpty {
                  move(meter.change, of: meter.meter)
                }
              }
              .monospacedDigit()
            }
            .typeStyle(.body)

            Meter(value: Double(meter.value), total: 100, fill: .mutedForeground)
              .accessibilityElement()
              .accessibilityLabel(
                meter.meter.goodWhen == .high
                  ? Text("higher is better", tableName: "Player")
                  : Text("lower is better", tableName: "Player"))
          }
          .accessibilityElement(children: .combine)
        }
      }
      .padding(16)
      .well()
    }
  }

  @ViewBuilder
  private func move(_ change: Int, of meter: ChapterCase.Meter) -> some View {
    if change == 0 {
      Text(Self.moveWords(change))
        .foregroundStyle(.mutedForeground)
    } else {
      let isUp = change > 0
      let isBig = abs(change) >= 25

      Label {
        Text(verbatim: ActivityNumberFormat.format(Double(change), signed: true))
          .accessibilityLabel(Text(verbatim: Self.moveWords(change)))
      } icon: {
        Image(
          systemName: isBig
            ? (isUp ? "chevron.up.2" : "chevron.down.2") : (isUp ? "arrow.up" : "arrow.down"))
      }
      .typeWeight(.medium)
      .foregroundStyle(isUp == (meter.goodWhen == .high) ? Color.successText : .warningText)
    }
  }

  private static func moveWords(_ change: Int) -> String {
    switch (change > 0, abs(change) >= 25) {
    case _ where change == 0:
      String(
        localized: "no change", table: "Player")
    case (true, true):
      String(localized: "much higher", table: "Player")
    case (true, false):
      String(
        localized: "a bit higher", table: "Player")
    case (false, true):
      String(
        localized: "much lower", table: "Player")
    case (false, false):
      String(
        localized: "a bit lower", table: "Player")
    }
  }

  @ViewBuilder
  private func conversation(_ steps: [CaseStep], confirmed: [SituationChoice]) -> some View {
    ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
      ForEach(Array(step.beat.messages.enumerated()), id: \.offset) { _, message in
        self.message(message)
      }
      // Stays where it was while deciding, so the pick moves nothing.
      if let visual = step.beat.visual {
        LessonVisualView(visual: visual, isQuestion: true)
      }
      VStack(alignment: .trailing, spacing: 8) {
        pick(step.move.label)
        effects(CasePath.meters(content, choices: Array(confirmed.prefix(index + 1))))
      }
      ForEach(Array(step.move.replies.enumerated()), id: \.offset) { _, reply in
        message(reply)
      }
      if let jump = step.move.timeJump {
        timeJump(jump)
      }
    }
  }

  private func timeJump(_ jump: ChapterCase.Move.TimeJump) -> some View {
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
        self.panel(panel)
      }
    }
  }

  private func panel(_ panel: ChapterCase.Panel) -> some View {
    let columns = stacksContent || panel.metrics.count < 2 ? 1 : 2

    return VStack(alignment: .leading, spacing: 12) {
      if let title = panel.title {
        panelLabel(Text(named(title)))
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
            Text(metric.value)
              .typeStyle(.readout)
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

  private func panelLabel(_ text: Text) -> some View {
    text
      .uppercaseLabel()
      .foregroundStyle(.faint)
  }

  private func message(_ message: ChapterCase.Message) -> some View {
    let slot = content.team.first { $0.id == message.from }
    let name = name(for: message.from)

    return AccessibilityStack(alignment: .top, spacing: 12, stackedSpacing: 8) {
      avatar(name, slot: slot)

      VStack(alignment: .leading, spacing: 2) {
        speaker(name, role: slot.flatMap { $0.ai || $0.role == name ? nil : named($0.role) })
          .typeStyle(.body)
        LessonRichText(named(message.text))
          .typeStyle(.reading)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .combine)
  }

  private func avatar(_ name: String, slot: ChapterCase.TeamSlot?) -> some View {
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

  private func pick(_ text: String) -> some View {
    let pick = LessonRichText.typeset(named(text))

    return ShareRow(share: 0.85, edge: .trailing) {
      RichInlineText(pick)
        .typeStyle(.reading)
        .learnerBubble()
        .accessibilityLabel(
          Text(
            "You: \(pick.quoted(spoken: true, legibility: legibilityWeight))", tableName: "Player",
            comment: "VoiceOver: the learner's pick in a challenge's conversation"))
    }
  }

  /// VoiceOver skips these, as on main: the meters above say the last move.
  @ViewBuilder
  private func effects(_ meters: [CaseMeterState]) -> some View {
    let moved = meters.filter { $0.change != 0 }

    if !moved.isEmpty {
      FlowLayout(spacing: 16, rowAlignment: .trailing, rowSpacing: 4) {
        ForEach(Array(moved.enumerated()), id: \.offset) { _, effect in
          HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text(named(effect.meter.label))
              .foregroundStyle(.mutedForeground)
            move(effect.change, of: effect.meter)
          }
        }
      }
      .typeStyle(.meta)
      .accessibilityHidden(true)
    }
  }

  private func outcome(_ outcome: ChapterCase.Outcome) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      panelLabel(
        Text(
          "What happened", tableName: "Player",
          comment:
            "[challenge-heading] Above how a challenge's path ended, before the learner checks it")
      )
      .accessibilityAddTraits(.isHeader)
      LessonRichText(named(outcome.text))
    }
    .padding(16)
    .frame(maxWidth: .infinity, alignment: .leading)
    .well()
  }

  private func debrief(outcome: ChapterCase.Outcome, steps: [CaseStep]) -> some View {
    let notes = steps.flatMap(\.move.notes)
    let good = notes.filter { $0.kind == .good }
    let improve = notes.filter { $0.kind == .improve }

    return VStack(alignment: .leading, spacing: 16) {
      Group {
        content.variant == .whatIf
          ? Text(
            "Scenario complete", tableName: "Player"
          )
          : Text("Challenge complete", tableName: "Player")
      }
      .typeStyle(.pageTitle)
      .accessibilityAddTraits(.isHeader)

      LessonRichText(named(outcome.text))
        .foregroundStyle(.mutedForeground)

      if !good.isEmpty || !improve.isEmpty {
        VStack(alignment: .leading, spacing: 16) {
          if !good.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
              Text(
                "Nicely done", tableName: "Player"
              )
              .uppercaseLabel()
              .foregroundStyle(.successText)
              .accessibilityAddTraits(.isHeader)
              ForEach(Array(good.enumerated()), id: \.offset) { _, note in
                Label {
                  LessonRichText(named(note.text))
                } icon: {
                  Image(systemName: "checkmark")
                    .foregroundStyle(.successText)
                }
              }
            }
          }

          if !good.isEmpty, !improve.isEmpty {
            Divider()
          }

          if !improve.isEmpty {
            VStack(alignment: .leading, spacing: 12) {
              Text(
                "To improve", tableName: "Player"
              )
              .uppercaseLabel()
              .foregroundStyle(.warningText)
              .accessibilityAddTraits(.isHeader)
              ForEach(Array(improve.enumerated()), id: \.offset) { _, note in
                VStack(alignment: .leading, spacing: 8) {
                  LessonRichText(named(note.text))
                  if let example = note.example {
                    LessonRichText(named(example))
                      .padding(.horizontal, 12)
                      .padding(.vertical, 8)
                      .background(
                        Color.warning.opacity(0.1),
                        in: .rect(cornerRadius: Radius.xl, style: .continuous))
                  }
                }
              }
            }
          }
        }
        .typeStyle(.reading)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(
          RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).strokeBorder(.border))
      }

      if !content.skills.isEmpty {
        SectionLabel(
          Text(
            "What you practiced", tableName: "Player"))
        FlowLayout(spacing: 8) {
          ForEach(content.skills) { skill in
            Text(named(skill.name))
              .chip(wraps: true)
          }
        }
      }

      if let practice = CasePath.practice(content, steps: steps) {
        SectionLabel(
          Text(
            "Next time, try…", tableName: "Player",
            comment: "A suggestion for the skill most often missed"))
        LessonRichText(named(practice.practice)).typeStyle(.reading)
      }
    }
  }

  private func name(for slotId: String) -> String {
    let people = content.team.filter { !$0.ai }

    if let index = people.firstIndex(where: { $0.id == slotId }), index < team.count {
      return team[index]
    }

    return content.team.first { $0.id == slotId }?.role ?? slotId
  }

  private func named(_ text: String) -> String {
    text.replacing(/\{\{([\w-]+)\}\}/) { name(for: String($0.output.1)) }
  }
}
