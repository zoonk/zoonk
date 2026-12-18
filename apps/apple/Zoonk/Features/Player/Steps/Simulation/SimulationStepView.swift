import SwiftUI

/// The rule being built on a rule screen: kept by the store so leaving forward saves it.
struct SituationRuleDraft: Hashable, Sendable {
  var action: String
  var trigger: String
  var value: Double
  var skip = false
}

/// Main's `simulation-progress.ts`, `situation-host.tsx` and `use-situation-leave.ts`.
enum SituationLeave {
  /// Only a situation set in a world, with a goal to save to, keeps a run or a rule.
  static func canKeep(_ situation: Situation, situations: LessonSituations?) -> Bool {
    situations != nil && situation.world != nil
  }

  /// The learner's edits, else the rule they saved for this slot while it still fits it, else the
  /// slot's first chips at their start.
  static func ruleDraft(
    edited: SituationRuleDraft?, world: SituationWorld?, slot: Situation.RuleSlot
  ) -> SituationRuleDraft {
    if let edited { return edited }

    if let saved = world?.rules.first(where: { $0.slot == slot.id }),
      let action = slot.actions.first(where: { $0.id == saved.action }),
      slot.triggers.contains(where: { $0.id == saved.trigger }),
      saved.value >= action.input.min, saved.value <= action.input.max
    {
      return SituationRuleDraft(action: action.id, trigger: saved.trigger, value: saved.value)
    }

    return SituationRuleDraft(
      action: slot.actions.first?.id ?? "", trigger: slot.triggers.first?.id ?? "",
      value: slot.actions.first?.input.start ?? 0)
  }

  static func rule(_ slot: Situation.RuleSlot, draft: SituationRuleDraft) -> SituationEngine.Rule? {
    guard !draft.skip,
      let action = slot.actions.first(where: { $0.id == draft.action }) ?? slot.actions.first
    else {
      return nil
    }

    return SituationEngine.Rule(
      action: action.id, slot: slot.id, trigger: draft.trigger, value: draft.value)
  }

  /// A run keeps the inputs it hides at their start, so the same moves as the decision the world
  /// kept (with a way back's amount, say) are no new decision.
  static func isKeptDecision(
    kept: [SituationChoice]?, played: [SituationChoice], situation: Situation
  ) -> Bool {
    guard let kept, kept.count == played.count else { return false }

    return zip(kept, played).allSatisfy { other, choice in
      let move = situation.beats.first { $0.id == choice.beat }?.moves.first {
        $0.id == choice.move
      }

      return other.beat == choice.beat && other.move == choice.move
        && (move?.inputs ?? []).filter(\.inRun).allSatisfy { input in
          (other.inputs[input.id] ?? input.start) == (choice.inputs[input.id] ?? input.start)
        }
    }
  }

  /// The learner's own run of this situation in the lesson, else their last kept one, else the
  /// tempting path it opens on.
  static func learnerRun(
    _ situation: Situation, state: LessonPlayerState, saved: [String: [SituationChoice]],
    context: SituationEngine.Context
  ) -> [SituationChoice] {
    let runStep = state.lessonOrder.compactMap { state.steps[$0] }.first { step in
      guard case .simulation(let content) = step.content else { return false }
      return content.screen == .run && content.situation.id == situation.id
    }

    let ended = { (choices: [SituationChoice]) in
      SituationEngine.run(situation, choices, context: context).isEnded
    }

    if let runStep {
      let played = Array(
        state.simulationChoices(runStep.id).prefix(state.revealed[runStep.id] ?? 0))
      if !played.isEmpty, ended(played) { return played }
      if let kept = saved[runStep.id], ended(kept) { return kept }
    }

    return situation.paths.tempting.map(\.sent)
  }

  struct WayBack {
    let before: SituationEngine.Ended
    let beat: Situation.Beat
    let cause: SituationCause
    /// The cause is an input of the move the learner kept, so only that input changes.
    let fixedMove: Bool
    let now: SituationEngine.Ended?
    let nowChoices: [SituationChoice]
    let selected: SituationChoice
  }

  /// What the way back shows: the learner's change, else the one they kept before, else their move.
  static func shownWayBack(
    _ situation: Situation, before: [SituationChoice], edited: [SituationChoice],
    saved: [SituationChoice]?, context: SituationEngine.Context
  ) -> WayBack? {
    let kept = edited.isEmpty ? (saved ?? []) : edited
    let first = wayBack(situation, before: before, changed: nil, context: context)
    let changed = kept.first { $0.beat == first?.beat.id }
    return wayBack(situation, before: before, changed: changed, context: context)
  }

  /// The causal beat of the learner's run, the run as it was, and as it is now.
  static func wayBack(
    _ situation: Situation, before: [SituationChoice], changed: SituationChoice?,
    context: SituationEngine.Context
  ) -> WayBack? {
    guard let first = SituationEngine.ended(situation, before, context: context),
      let cause = SituationEngine.findCause(situation, before, context: context),
      let beat = situation.beats.first(where: { $0.id == cause.beat })
    else {
      return nil
    }

    let own = before.first { $0.beat == beat.id }
    let selected =
      changed ?? own ?? SituationChoice(beat: beat.id, move: beat.moves.first?.id ?? "")
    let fixedMove =
      if case .caused(_, let sound) = cause { sound.move == own?.move } else { false }
    let nowChoices = SituationEngine.replaceChoice(
      situation, before, with: selected, context: context)

    return WayBack(
      before: first, beat: beat, cause: cause, fixedMove: fixedMove,
      now: SituationEngine.ended(situation, nowChoices, context: context), nowChoices: nowChoices,
      selected: selected)
  }
}

/// A situation's screens: decide and see the consequence, change one thing and compare, build a
/// rule, and the graded twist.
struct SimulationStepView: View {
  let step: LessonStep
  let content: SimulationContent
  let state: LessonPlayerState
  let store: LessonPlayerStore
  let part: LessonStepPart

  private var situation: Situation { content.situation }

  private var words: SituationWords {
    SituationWords(
      situation: situation, locale: formattingLocale(store.lesson?.language ?? "en"))
  }

  private var saved: [String: [SituationChoice]] { store.lesson?.situations?.saved ?? [:] }

  /// Each run starts from the learner's world before this lesson's own first keep, or its seed.
  private var context: SituationEngine.Context {
    state.situationContexts[situation.id] ?? SituationEngine.Context()
  }

  private var isLocked: Bool { state.phase != .playing }

  var body: some View {
    switch content.screen {
    case .run: run
    case .wayBack: wayBack
    case .rule:
      SimulationRuleView(step: step, content: content, store: store, part: part, words: words)
    case .twist: twist
    }
  }

  // MARK: Run

  @ViewBuilder
  private var run: some View {
    let choices = state.simulationChoices(step.id)
    let confirmed = state.revealed[step.id] ?? 0
    let played = Array(choices.prefix(confirmed))
    let result = SituationEngine.run(situation, played, context: context)

    switch result {
    case .ended(let outcome, let turn, let run):
      if part == .screen {
        LessonQuestionText(text: words.fill(outcome.title, state: run, turn: turn))

        switch situation.view {
        case .ledger(_, _, let quantity, let label):
          SituationLedger(
            bars: words.quantityBars(quantity, state: run), caption: label, marked: turn)
        case .conversation(let readings):
          SituationReadings(rows: readings.compactMap { words.reading($0, state: run) })
        case .drawing:
          SituationDrawingView(situation: situation, shown: SituationEngine.shownAt(result))
        }

        LessonRichText(words.fill(outcome.text, state: run, turn: turn))
          .typeStyle(.lessonText)
      }
    case .awaiting(let beat, _):
      deciding(
        beat, pending: choices.indices.contains(confirmed) ? choices[confirmed] : nil,
        played: played)
    case .invalid:
      if let beat = situation.beats.first {
        deciding(beat, pending: nil, played: [])
      }
    }
  }

  @ViewBuilder
  private func deciding(
    _ beat: Situation.Beat, pending: SituationChoice?, played: [SituationChoice]
  )
    -> some View
  {
    switch part {
    case .screen:
      LessonQuestionText(text: beat.prompt)

      if case .ledger(let fact, let label, _, _) = situation.view {
        SituationLedger(bars: words.factBars(fact), caption: label, current: beat.turn)
      }

      SituationDrawingView(
        situation: situation,
        shown: SituationEngine.shownBeforeEnd(
          situation, played + (pending.map { [$0] } ?? []), context: context))

      if let lines = beat.lines, !lines.isEmpty {
        SituationLines(lines: lines)
      }
    case .turn:
      SituationMoves(
        beat: beat, choice: pending, words: words, inRunOnly: true, isLocked: isLocked
      ) { choice in
        store.select(choice.map { .simulation(choices: played + [$0], optionId: nil) })
      }
      // Reopened, the run starts on the learner's last moves, picked but not yet confirmed.
      .onAppear {
        if state.answers[step.id] == nil, let last = saved[step.id], !last.isEmpty {
          store.restore(.simulation(choices: last, optionId: nil), for: step.id)
        }
      }
    }
  }

  // MARK: Way back

  @ViewBuilder
  private var wayBack: some View {
    let before = SituationLeave.learnerRun(
      situation, state: state, saved: saved, context: context)
    if let back = SituationLeave.shownWayBack(
      situation, before: before, edited: state.simulationChoices(step.id), saved: saved[step.id],
      context: context)
    {
      switch part {
      case .screen:
        if case .protected = back.cause {
          LessonQuestionText(text: situation.wayBack.afterSound)
        } else {
          LessonQuestionText(text: situation.wayBack.afterBite)
        }

        wayBackFigure(back)
      case .turn:
        wayBackTurn(back, before: before)
      }
    }
  }

  @ViewBuilder
  private func wayBackTurn(_ back: SituationLeave.WayBack, before: [SituationChoice]) -> some View {
    let change = { (choice: SituationChoice?) in
      guard let choice,
        let next = SituationLeave.wayBack(
          situation, before: before, changed: choice, context: context)
      else {
        return
      }

      store.select(.simulation(choices: next.nowChoices, optionId: nil))
    }

    VStack(alignment: .leading, spacing: 24) {
      if back.fixedMove {
        let move = back.beat.moves.first { $0.id == back.selected.move }

        ForEach(move?.inputs ?? []) { input in
          let value = back.selected.inputs[input.id] ?? input.start

          SituationStepper(
            input: input, value: value, text: words.value(value, unit: input.unit),
            isDisabled: isLocked
          ) { next in
            var choice = back.selected
            choice.inputs[input.id] = next
            change(choice)
          }
        }
      } else {
        SituationMoves(
          beat: back.beat, choice: back.selected, words: words, inRunOnly: false,
          isLocked: isLocked, onChange: change)
      }

      SituationCompare(
        rows: situation.wayBack.readings.compactMap { id in
          guard let was = words.reading(id, state: back.before.state),
            let now = back.now.flatMap({ words.reading(id, state: $0.state) })
          else {
            return nil
          }

          return SituationCompare.Row(label: was.label, before: was.text, after: now.text)
        }, isHidden: !isConversation)
    }
  }

  private var isConversation: Bool {
    if case .conversation = situation.view { true } else { false }
  }

  /// The run as it is now (or as it was, before a change) over a ghost of the run as it was.
  @ViewBuilder
  private func wayBackFigure(_ back: SituationLeave.WayBack) -> some View {
    let shown = back.now ?? back.before

    switch situation.view {
    case .ledger(_, _, let quantity, let label):
      SituationLedger(
        bars: words.quantityBars(quantity, state: shown.state), caption: label,
        ghost: words.quantityBars(quantity, state: back.before.state), marked: shown.outcomeTurn)
    case .drawing:
      SituationDrawingView(
        situation: situation, shown: SituationEngine.shownAt(shown),
        ghost: SituationEngine.shownAt(back.before))
    case .conversation:
      EmptyView()
    }
  }

  // MARK: Twist

  /// A twist's own figures, drawn as the decision draws its case, so nothing is remembered from
  /// earlier screens. A drawing shows the moves so far, never the end a check grades; a plan
  /// twist's drawing follows its picks, so the plan draws it.
  @ViewBuilder
  private func twistLedger(facts: [String: SituationFactValue], played: [SituationChoice]?)
    -> some View
  {
    switch situation.view {
    case .ledger(let fact, let label, _, _):
      SituationLedger(bars: words.factBars(fact, facts: facts), caption: label)
    case .drawing:
      if let played {
        SituationDrawingView(
          situation: situation,
          shown: SituationEngine.shownBeforeEnd(situation, played, context: .init(facts: facts)),
          facts: facts)
      }
    case .conversation:
      EmptyView()
    }
  }

  @ViewBuilder
  private var twist: some View {
    switch content.twist {
    case .predict(let predict):
      switch part {
      case .screen:
        LessonQuestionText(text: predict.prompt)
        twistLedger(facts: predict.facts, played: predict.choices)
      case .turn:
        let correct = predict.options.first.flatMap {
          SituationEngine.gradeTwist(situation, twistId: predict.id, optionId: $0.id)
        }
        let selected: String? =
          if case .simulation(_, let optionId) = state.answers[step.id] { optionId } else { nil }
        let result = state.results[step.id]

        LessonOptionList(
          options: predict.options.map {
            LessonOption(id: $0.id, text: $0.text, isCorrect: $0.id == correct?.correctOptionId)
          },
          selectedId: selected, isChecked: result?.checked == true,
          pickedCorrect: result?.isCorrect, isLocked: isLocked
        ) { store.select(.simulation(choices: nil, optionId: $0)) }
      }
    case .plan(let plan):
      switch part {
      case .screen:
        LessonQuestionText(text: plan.prompt)
        twistLedger(facts: plan.facts, played: nil)
      case .turn:
        SimulationPlanView(
          step: step, plan: plan, situation: situation, state: state, store: store, words: words)
      }
    case nil:
      EmptyView()
    }
  }
}

/// A plan twist: the learner decides each beat it reaches afresh, on the situation's seeded state.
/// A plan passes when its run ends where the twist accepts, so several plans can pass.
private struct SimulationPlanView: View {
  let step: LessonStep
  let plan: Situation.Twist.Plan
  let situation: Situation
  let state: LessonPlayerState
  let store: LessonPlayerStore
  let words: SituationWords

  /// The picks stay while a later beat is still open, which the answer can't hold yet, so they're
  /// kept with the screen's work: rereading an earlier screen and coming back finds them.
  @ActivityState private var picks: [SituationChoice]

  init(
    step: LessonStep, plan: Situation.Twist.Plan, situation: Situation, state: LessonPlayerState,
    store: LessonPlayerStore, words: SituationWords
  ) {
    self.step = step
    self.plan = plan
    self.situation = situation
    self.state = state
    self.store = store
    self.words = words
    _picks = ActivityState(wrappedValue: state.simulationChoices(step.id), "picks")
  }

  var body: some View {
    let reached = Self.reached(situation, plan: plan, picks: picks)

    VStack(alignment: .leading, spacing: 24) {
      SituationDrawingView(
        situation: situation,
        shown: SituationEngine.shownBeforeEnd(
          situation, reached.played, context: .init(facts: plan.facts)),
        facts: plan.facts)

      ForEach(Array(reached.beats.enumerated()), id: \.element.id) { index, beat in
        VStack(alignment: .leading, spacing: 12) {
          if index > 0 {
            LessonRichText(beat.prompt)
              .typeStyle(.lessonText)
              .foregroundStyle(.mutedForeground)
          }

          SituationMoves(
            beat: beat, choice: picks.first { $0.beat == beat.id }, words: words,
            inRunOnly: false, isLocked: state.phase != .playing
          ) { choice in
            pick(beat, choice)
          }
        }
      }
    }
  }

  private func pick(_ beat: Situation.Beat, _ choice: SituationChoice?) {
    let next = picks.filter { $0.beat != beat.id } + (choice.map { [$0] } ?? [])
    let reached = Self.reached(situation, plan: plan, picks: next)
    picks = next
    store.select(reached.complete ? .simulation(choices: reached.played, optionId: nil) : nil)
  }

  /// The beats a plan reaches with these picks, the last one still open when it has no pick yet.
  static func reached(_ situation: Situation, plan: Situation.Twist.Plan, picks: [SituationChoice])
    -> (beats: [Situation.Beat], complete: Bool, played: [SituationChoice])
  {
    let context = SituationEngine.Context(facts: plan.facts)
    var played: [SituationChoice] = []
    var beats: [Situation.Beat] = []

    for _ in situation.beats {
      guard case .awaiting(let beat, _) = SituationEngine.run(situation, played, context: context)
      else {
        break
      }

      beats.append(beat)
      guard let pick = picks.first(where: { $0.beat == beat.id }) else {
        return (beats, false, played)
      }
      played.append(pick)
    }

    return (beats, SituationEngine.run(situation, played, context: context).isEnded, played)
  }
}

/// The learner's rule as a sentence over the situation's chips, run on a separate practice case so
/// they see what it does: a drawing draws that case as the rule leaves it. Nothing here is graded,
/// and "Not now" leaves it unsaved.
private struct SimulationRuleView: View {
  let step: LessonStep
  let content: SimulationContent
  let store: LessonPlayerStore
  let part: LessonStepPart
  let words: SituationWords

  @Environment(\.horizontalSizeClass) private var sizeClass

  var body: some View {
    if let slot = content.ruleSlot {
      switch part {
      case .screen:
        LessonQuestionText(text: slot.prompt)
        SituationDrawingView(
          situation: content.situation, shown: SituationEngine.shownAt(practice(slot)),
          facts: slot.practice.facts)
      case .turn:
        turn(slot)
      }
    }
  }

  private func draft(_ slot: Situation.RuleSlot) -> SituationRuleDraft {
    store.ruleDraft(step.id, situation: content.situation, slot: slot)
  }

  private func practice(_ slot: Situation.RuleSlot) -> SituationEngine.Result {
    let draft = draft(slot)
    let rule = SituationEngine.Rule(
      action: draft.action, slot: slot.id, trigger: draft.trigger, value: draft.value)
    return SituationEngine.run(
      content.situation, slot.practice.choices,
      context: .init(facts: slot.practice.facts, rule: rule))
  }

  private func turn(_ slot: Situation.RuleSlot) -> some View {
    let draft = draft(slot)
    let action = slot.actions.first { $0.id == draft.action } ?? slot.actions.first
    let readout: (label: String, text: String)? =
      if case .ended(_, _, let run) = practice(slot) {
        words.reading(slot.readout.reading, state: run)
      } else {
        nil
      }
    let update = { (change: (inout SituationRuleDraft) -> Void) in
      var next = draft
      change(&next)
      next.skip = false
      store.setRuleDraft(next, for: step.id)
    }

    let trigger = chip(
      slot.words.beforeTrigger, options: slot.triggers.map { ($0.id, $0.label) },
      value: draft.trigger
    ) { id in
      update { $0.trigger = id }
    }

    let actionChip = chip(
      slot.words.beforeAction, options: slot.actions.map { ($0.id, $0.label) },
      value: draft.action
    ) { id in
      update { draft in
        draft.action = id
        draft.value = slot.actions.first { $0.id == id }?.input.start ?? draft.value
      }
    }

    let amount = action.map { action in
      VStack(alignment: .leading, spacing: 8) {
        SituationStepper(
          input: action.input, value: draft.value,
          text: words.value(draft.value, unit: action.input.unit), showsLabel: false
        ) { value in
          update { $0.value = value }
        }
        .fixedSize()

        if let after = slot.words.afterAmount {
          Text(verbatim: after).foregroundStyle(.mutedForeground)
        }
      }
    }

    return VStack(alignment: .leading, spacing: 20) {
      Group {
        // A compact width stacks each phrase over its control, so a long chip isn't cut off.
        if sizeClass == .compact {
          VStack(alignment: .leading, spacing: 8) {
            phrase(slot.words.beforeTrigger)
            trigger
            phrase(slot.words.beforeAction).padding(.top, 12)
            actionChip
            amount
          }
        } else {
          Grid(alignment: .leading, horizontalSpacing: 24, verticalSpacing: 16) {
            GridRow {
              phrase(slot.words.beforeTrigger)
              trigger
            }

            GridRow {
              phrase(slot.words.beforeAction)
              actionChip
            }

            if let amount {
              GridRow {
                Color.clear.frame(width: 1, height: 1)
                amount
              }
            }
          }
        }
      }
      .typeStyle(.lessonText)

      if let readout {
        RuleReadout(text: slot.readout.text.replacingOccurrences(of: "{value}", with: readout.text))
      }

      if store.canKeep(content.situation) {
        RuleNotNow { store.skipRule(draft) }
      }
    }
  }

  private func phrase(_ text: String) -> some View {
    Text(verbatim: text).foregroundStyle(.mutedForeground)
  }

  /// One option is a fixed chip; more open a menu from a chip of the same outline, as main's
  /// select sits beside its fixed chip.
  @ViewBuilder
  private func chip(
    _ label: String, options: [(id: String, label: String)], value: String,
    onChange: @escaping (String) -> Void
  ) -> some View {
    if options.count == 1, let only = options.first {
      Text(verbatim: only.label)
        .typeStyle(.lessonText.weight(.semibold))
        .chipOutline()
    } else {
      let selected = options.first { $0.id == value }?.label ?? ""

      Menu {
        Picker(selection: Binding(get: { value }, set: onChange)) {
          ForEach(options, id: \.id) { option in
            Text(verbatim: option.label).tag(option.id)
          }
        } label: {
          Text(verbatim: label)
        }
        .pickerStyle(.inline)
      } label: {
        HStack(spacing: 12) {
          Text(verbatim: selected)
          Image(systemName: "chevron.up.chevron.down")
            .imageScale(.small)
            .foregroundStyle(.mutedForeground)
        }
        .chipOutline()
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(verbatim: label))
      .accessibilityValue(Text(verbatim: selected))
    }
  }
}

extension View {
  fileprivate func chipOutline() -> some View {
    padding(.horizontal, 20)
      .padding(.vertical, 12)
      .overlay { RoundedRectangle(cornerRadius: Radius.xxl).strokeBorder(.border) }
  }
}
