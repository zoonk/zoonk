import AVFAudio
import SwiftUI

struct SkillTestScreen: View {
  @Environment(SkillTestStore.self) private var store
  @Environment(SessionStore.self) private var session
  @Environment(AppRouter.self) private var router
  let route: SkillTestRoute
  @State private var opened: SkillSitting?
  @State private var visit = Visit()

  private final class Visit {
    var sittings: [String: Resource<SkillSitting>] = [:]
  }

  private func sitting(_ id: String) -> Resource<SkillSitting> {
    visit.sittings.kept(id) { store.sitting(id) }
  }

  var body: some View {
    NavigationStack { screen.lineLimit(nil).navigationBarTitleDisplayMode(.inline) }.id(
      session.authenticatedSession
    ).reopensAfterRelaunch(sitting.map { "/skill-test/\($0)" })
  }

  private var sitting: String? {
    if let opened { return opened.id }
    switch route {
    case .sitting(let id): return id
    case .start(let key, let level, _, _):
      return store.options(key).value?.option(at: level)?.sittingID
    }
  }

  private var screen: some View {
    Group {
      if let opened {
        SkillTestRun(initial: opened)
      } else {
        switch route {
        case .sitting(let id): read(sitting(id)) { SkillTestRun(initial: $0) }
        case .start(let key, let level, let replacing, let generation):
          read(store.options(key)) { options in
            if let option = options.option(at: level) {
              if let id = option.sittingID {
                read(sitting(id)) { SkillTestRun(initial: $0) }
              } else {
                SkillTestStart(
                  option: option, options: options, replacing: replacing, generation: generation
                ) { opened = $0 }
              }
            } else {
              unavailable
            }
          }
        }
      }
    }
  }

  private var unavailable: some View {
    BrandPageFailure { router.dismissTask() }.toolbar {
      ToolbarItem(placement: .cancellationAction) {
        PracticeCloseButton(action: router.dismissTask)
      }
    }
  }

  private func read<T: Equatable & Sendable, Content: View>(
    _ resource: Resource<T>, @ViewBuilder content: (T) -> Content
  ) -> some View {
    Group {
      switch resource.state {
      case .loaded(let value): content(value)
      case .failed, .empty:
        BrandPageFailure { await resource.refresh() }.toolbar {
          ToolbarItem(placement: .cancellationAction) {
            PracticeCloseButton(action: router.dismissTask)
          }
        }
      default: PageLoading()
      }
    }.loads(resource)
  }
}

private struct SkillTestStart: View {
  @Environment(SkillTestStore.self) private var store
  @Environment(AppRouter.self) private var router
  @State private var starting = VisitRequest<SkillOpening>()
  @State private var moreTime: Bool
  @State private var writing: String?
  @State private var failed = false
  let option: SkillOption
  let options: SkillOptions
  let replacing: String?
  let open: (SkillSitting) -> Void

  init(
    option: SkillOption, options: SkillOptions, replacing: String?, generation: String?,
    open: @escaping (SkillSitting) -> Void
  ) {
    self.option = option
    self.options = options
    self.replacing = replacing
    self.open = open
    _moreTime = State(initialValue: options.moreTime)
    _writing = State(initialValue: generation)
  }

  var body: some View {
    let title = option.target.name(option.title)
    let rules = options.passRules
    let day = option.testedAt
    Group {
      if writing != nil {
        PracticeQuestionsPreparingView(
          topic: title, isStarting: false, isWriting: true, start: start)
      } else {
        ScrollView {
          VStack(alignment: .leading, spacing: 32) {
            VStack(alignment: .leading, spacing: 8) {
              SkillTestHeading(target: option.target, title: option.title)
              if day == nil {
                Text(
                  "On your own. Once you start, the clock runs.", tableName: "SkillTest",
                  comment: "Take the test without help. The clock runs from Start."
                ).fixedSize(horizontal: false, vertical: true).foregroundStyle(.mutedForeground)
              }
            }
            if let day {
              HStack(spacing: 16) {
                DateLeaf(isoDate: PlanDate.today(day))
                Text("You passed", tableName: "SkillTest")
              }
            } else {
              BigQuantity(
                testMinutes(moreTime ? rules.extendedMinutes : rules.minutes), style: .poster(72))
              VStack(spacing: 14) {
                if option.target.isLanguage {
                  part(
                    "book", Text("Read and listen", tableName: "SkillTest"),
                    Text(verbatim: MockLabels.questionCount(rules.questionsPerSkill * 2)))
                  if let words = option.writingWords {
                    part(
                      "pencil",
                      Text(
                        "Write", tableName: "SkillTest", comment: "Writing part of a language test."
                      ),
                      Text(
                        "At least \(words) words", tableName: "SkillTest",
                        comment: "Beside “Write”, before a test: how long the text has to be."))
                  }
                  part(
                    "mic",
                    Text(
                      "Talk", tableName: "SkillTest", comment: "Spoken part of a language test."),
                    Text(verbatim: studyDuration(minutes: rules.callSeconds / 60)))
                } else {
                  QuestionMeter(questions: rules.courseQuestions, toPass: rules.course)
                  HStack {
                    Text(verbatim: MockLabels.questionCount(rules.courseQuestions))
                    Spacer()
                    Text(
                      "\(rules.course) to pass", tableName: "SkillTest",
                      comment: "How many correct answers pass a test."
                    ).foregroundStyle(.mutedForeground)
                  }
                  Divider()
                }
                Toggle(isOn: $moreTime) {
                  HStack(spacing: 12) {
                    if option.target.isLanguage {
                      Image(systemName: "timer").frame(width: 22).accessibilityHidden(true)
                    }
                    Text(
                      "More time", tableName: "SkillTest",
                      comment: "Switch to double the test time.")
                    Spacer()
                    Text(verbatim: testMinutes(rules.extendedMinutes)).typeStyle(.meta)
                      .foregroundStyle(.mutedForeground)
                  }
                }.disabled(starting.isRunning)
              }
            }
          }.frame(maxWidth: 600, alignment: .leading).scenePadding()
        }.bottomBar(note: day == nil ? barNote : nil) {
          if day != nil {
            PracticeMainButton(
              title: LocalizedStringResource("Back", table: "SkillTest"), action: router.dismissTask
            )
          } else {
            actions
          }
        }
      }
    }.toolbar {
      ToolbarItem(placement: .cancellationAction) {
        PracticeCloseButton(action: router.dismissTask)
      }
    }.task(id: writing) {
      guard let writing else { return }
      do { try await store.wait(writing) } catch { if !Task.isCancelled { failed = true } }
      if !Task.isCancelled { self.writing = nil }
    }.onVisitEnd { starting.leave() }
  }

  /// Start was pressed without a subscription, and there's still none: one bought meanwhile brings
  /// Start back.
  private var isGated: Bool {
    guard case .refused(let refusal) = starting.outcome else { return false }
    return refusal.isPlusRequired && options.access != .open
  }

  /// Why Start didn't open the test, over it.
  private var barNote: BarNote? {
    if isGated {
      return .gate(
        LocalizedStringResource(
          "This test needs a subscription", table: "SkillTest",
          comment: "Over Subscribe, once a free learner pressed Start."))
    }
    if case .microphone = starting.outcome {
      return BarNote {
        VStack(alignment: .leading, spacing: 8) {
          Text("Allow the microphone. The test ends with a call.", tableName: "SkillTest")
            .foregroundStyle(.mutedForeground)
          CallMicrophoneOff(onType: nil)
        }
      }
    }
    if case .refused(let refusal) = starting.outcome, refusal.status == 503 {
      return BarNote { CallGate(paused: true, limit: nil, lock: nil) }
    }
    return failed
      ? BarNote(
        LocalizedStringResource(
          "That didn’t go through. Try again in a moment.", table: "SkillTest")) : nil
  }

  @ViewBuilder private var actions: some View {
    if isGated {
      SubscribeButton().buttonStyle(.mainAction).keyboardShortcut(.defaultAction)
    } else if case .refused(let refusal) = starting.outcome, let limit = refusal.limit {
      if refusal.resource == "callSeconds" {
        LimitNotice(limit: limit, kind: .callTime)
      } else {
        LimitNotice(limit: limit)
      }
    } else {
      PracticeMainButton(
        title: failed
          ? LocalizedStringResource("Try again", table: "Practice")
          : LocalizedStringResource(
            "Start", table: "SkillTest", comment: "[start-button] Start the test."),
        isBusy: starting.isRunning, action: start)
    }
  }

  @ViewBuilder private func part(_ icon: String, _ label: Text, _ value: Text) -> some View {
    HStack(spacing: 12) {
      Image(systemName: icon).frame(width: 22).accessibilityHidden(true)
      label
      Spacer()
      value.typeStyle(.meta).foregroundStyle(.mutedForeground)
    }
    Divider()
  }

  private func start() {
    failed = false
    starting.run {
      if option.target.isLanguage, options.access == .open,
        !(await AVAudioApplication.requestRecordPermission())
      {
        return .microphone
      }
      guard !Task.isCancelled else { return nil }
      let result = await store.open(option, extra: moreTime, replacing: replacing)
      if case .later = result, let choice = option.target.choice {
        await store.options(choice).refresh()
      }
      return result
    } then: { result in
      switch result {
      case .opened(let test): open(test)
      case .writing(let id): writing = id
      case .refused(let refusal): failed = refusal.limit == nil && !refusal.isPlusRequired
      case .failed: failed = true
      default: break
      }
    }
  }
}

func testMinutes(_ minutes: Int) -> String {
  String(
    localized: "\(minutes) min", table: "Voice", locale: .appLanguage, comment: "A task's length")
}

/// Main's `QuestionMeter`: a part for every question, filled for each one right, and a notch where a
/// pass is.
struct QuestionMeter: View {
  let questions: Int
  /// Left out before the test, when nothing is done yet.
  var right: Int?
  let toPass: Int

  var body: some View {
    let meter = MeterParts(
      parts: (0..<questions).map { .init(fill: $0 < right ?? 0 ? .color(.success) : .track) },
      height: 12
    ).overlay { MeterTick(share: Double(toPass) / Double(max(1, questions))) }
    if let right {
      meter.accessibilityElement(children: .ignore).accessibilityLabel(
        Text("\(right) of \(questions) right", tableName: "Practice"))
    } else {
      meter.accessibilityHidden(true)
    }
  }
}

struct SkillTestHeading: View {
  let target: SkillTarget
  let title: String?
  var body: some View {
    Text(
      "\(Text(verbatim:target.name(title))) \(Text(verbatim:target.levelName).foregroundStyle(.mutedForeground))"
    )
    .typeStyle(.pageTitle).lineLimit(nil).fixedSize(horizontal: false, vertical: true)
    .accessibilityAddTraits(.isHeader)
  }
}
