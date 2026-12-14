import SwiftUI

/// What every story screen draws from beyond its beat.
struct StoryFacts {
  var buddy: BuddyLook
  var buddyName: String
  var goalID: String?
  var testedOut = false
  /// When a lost duel comes back, said under its showdown.
  var rematch: DuelRematch?
  var soundsEnabled = true
}

/// The story's buddy, as tall as main's stage draws it.
private struct StoryBuddy: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let look: BuddyLook
  var reaction: ActReaction<BuddyAct>?

  var body: some View {
    BuddyFigure(look: look, height: figureHeight, expression: .happy, reaction: reaction)
  }

  private var figureHeight: CGFloat {
    if height == .compact { return 112 }
    return width == .regular ? 288 : 220
  }
}

/// A peak's one burst, around its stage's object; only on the press that opened the screen.
private struct StoryBurst: View {
  @Environment(\.celebrates) private var celebrates

  static let sparks: [Burst.Spark] = [
    .init(size: 13, x: -128, y: -50), .init(size: 10, x: -68, y: -118),
    .init(size: 14, x: 18, y: -136), .init(size: 10, x: 98, y: -96),
    .init(size: 13, x: 136, y: -8), .init(size: 10, x: 104, y: 82),
    .init(size: 12, x: -12, y: 132), .init(size: 10, x: -108, y: 84),
  ]

  var body: some View {
    if celebrates {
      Burst(sparks: Self.sparks, delay: .beat, holdsStill: true)
    }
  }
}

/// One beat's screen: its object, its title and its one label or row of readouts.
struct StoryBeatScreen: View {
  let beat: StoryBeat
  let facts: StoryFacts
  /// Whether Continue just opened it, so it plays its one beat.
  let arrives: Bool
  /// A glasses screen's choice, once made.
  var worn: Bool?
  /// The week's ask about a reminder, until it's answered.
  var ask: Binding<ReminderAsk>?

  var body: some View {
    switch beat {
    case .done(let done):
      StoryDoneScreen(done: done, facts: facts, arrives: arrives)
    case .duelOutcome(let duel):
      DuelShowdown(
        facts: DuelShowdownFacts(
          answered: duel.answered, badge: duel.badgeId != nil, brainPower: duel.brainPower,
          correct: duel.correct, outcome: duel.won ? .won : .lost, passMark: duel.passMark,
          rematch: duel.won ? nil : facts.rematch, wins: duel.wins,
          prizeBrainPower: duel.prizeBrainPower),
        buddy: facts.buddy, arrives: arrives, soundsEnabled: facts.soundsEnabled)
    case .level(let level):
      StoryLevelScreen(level: level)
    case .energy(let energy):
      StoryEnergyScreen(energy: energy, arrives: arrives)
    case .missions(let missions):
      StoryMissionsScreen(missions: missions, facts: facts)
    case .milestone(let milestone):
      StoryMilestoneScreen(beat: milestone, facts: facts, arrives: arrives, worn: worn)
    case .certificate(let certificate):
      StoryCertificateScreen(facts: certificate.certificate)
    case .chapter(let chapter):
      StoryChapterScreen(chapter: chapter, goalID: facts.goalID)
    case .week(let beat):
      StoryWeekScreen(week: beat.week, ask: ask)
    case .setDone(let beat):
      StorySetDoneScreen(beat: beat, arrives: arrives)
    case .nextLevel(let beat):
      NextLevelStage(offer: beat.offer, arrives: arrives)
    }
  }
}

// MARK: - Done

private struct StoryDoneScreen: View {
  let done: StoryBeat.Done
  let facts: StoryFacts
  let arrives: Bool

  var body: some View {
    Stage(title: title) {
      StoryBuddy(look: facts.buddy, reaction: arrives ? ActReaction(act: .cheer) : nil)
    } readouts: {
      StageReadouts {
        if done.brainPower > 0 {
          StageBrainPower(points: done.brainPower)
        }

        answers
        if let fixed = done.mistakesFixed, fixed > 0 {
          StageReadout(
            label: Text("\(fixed) mistakes fixed", tableName: "Session")
          ) {
            FixedMarks(count: fixed)
          }
        }
      }
    }
  }

  @ViewBuilder
  private var answers: some View {
    if let score = done.netScore {
      StageReadout(
        label: Text(
          "score", tableName: "Session",
          comment: "Under a number: a swipe round's score, its right answers minus its wrong.")
      ) {
        Text(score, format: .number)
          .stageReadoutStyle()
          .foregroundStyle(Color(.foreground))
      }
    } else if done.total > 0 {
      StageReadout(
        label: done.taskKind == .learn && done.mistakesFixed != nil
          ? Text("\(done.correct) of \(done.total) right on the first try", tableName: "Session")
          : Text(
            "\(done.correct) of \(done.total) right", tableName: "Session",
            comment: "Under a task's answer marks: the answers it got right out of all asked.")
      ) {
        AnswerMarks(marks: marks)
      }
    }
  }

  /// In the order given when the result has them; otherwise the right ones first, as a meter.
  private var marks: [StoryBeat.Mark] {
    if let marks = done.marks, !marks.isEmpty {
      return marks
    }

    return (0..<done.total).map { $0 < done.correct ? .right : .wrong }
  }

  private var title: LocalizedStringResource {
    switch done.taskKind {
    case .learn:
      facts.testedOut
        ? LocalizedStringResource(
          "You already knew this", table: "Session",
          comment: "A lesson's end, when the learner tested out of it.")
        : LocalizedStringResource(
          "Lesson complete", table: "Session", comment: "A lesson's end.")
    case .review:
      LocalizedStringResource("Review complete", table: "Session", comment: "A review's end.")
    case .practice:
      LocalizedStringResource(
        "Practice complete", table: "Session", comment: "A practice's end.")
    case .produce:
      LocalizedStringResource(
        "Writing complete", table: "Session", comment: "A writing task's end.")
    case .checkpoint:
      LocalizedStringResource(
        "Challenge complete", table: "Session", comment: "A challenge's end.")
    }
  }
}

/// Main's `AnswerMarks`: a task's answers as marks in the order they were given, blue right,
/// pink-red wrong, amber part-right. On the press that finished the task they fill in as a meter.
struct AnswerMarks: View {
  @Environment(\.celebrates) private var celebrates
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var filled = false

  let marks: [StoryBeat.Mark]

  /// As many marks as a phone's readout holds at full width; more share the same room, thinner.
  private var isRoomy: Bool { marks.count <= 12 }

  private var fills: Bool { celebrates && !reduceMotion }

  var body: some View {
    HStack(spacing: isRoomy ? 4 : 1) {
      ForEach(Array(marks.enumerated()), id: \.offset) { _, mark in
        RoundedRectangle(cornerRadius: 2, style: .continuous)
          .fill(color(mark))
          .frame(width: isRoomy ? 10 : nil)
          .frame(maxWidth: isRoomy ? nil : .infinity)
      }
    }
    .frame(width: isRoomy ? nil : 112, height: 24)
    .scaleEffect(x: fills && !filled ? 0.001 : 1, anchor: .leading)
    .task {
      guard fills, !filled else { return }

      withAnimation(.easeOut(duration: .fill).delay(.beat)) {
        filled = true
      }
    }
  }

  private func color(_ mark: StoryBeat.Mark) -> Color {
    switch mark {
    case .right: .success
    case .wrong: Color.destructive.opacity(0.7)
    case .partial: .warning
    }
  }
}

/// Main's `FixedMarks`: one blue check per mistake fixed, five at most; the label carries the count.
private struct FixedMarks: View {
  let count: Int

  var body: some View {
    HStack(spacing: 6) {
      ForEach(0..<min(count, 5), id: \.self) { _ in
        Image(systemName: "checkmark")
          .font(.system(size: 13, weight: .bold))
          .foregroundStyle(Color(.systemBackground))
          .frame(width: 28, height: 28)
          .background(.success, in: .circle)
      }
    }
  }
}

// MARK: - Level and Energy

private struct StoryLevelScreen: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let level: StoryBeat.Level

  var body: some View {
    Stage(
      title: LocalizedStringResource(
        "Account level \(level.level)", table: "Navigation",
        comment: "A story screen's title: the level the learner just reached.")
    ) {
      ZStack {
        LevelBelt(
          belt: ProgressBelt(rawValue: level.color) ?? .white, level: level.level, marked: true
        )
        .frame(maxWidth: height == .compact ? 192 : width == .regular ? 416 : 300)
        StoryBurst()
      }
    } readouts: {
      if level.brainPower > 0 {
        Label {
          Text(
            "\(level.brainPower) Brain Power in total", tableName: "Session",
            comment: "Under a new level's title: the Brain Power the learner has now reached.")
        } icon: {
          Image(systemName: "brain")
        }
        .stageLabel()
        .foregroundStyle(.brainText)
      }
    }
  }
}

private struct StoryEnergyScreen: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let energy: StoryBeat.Energy
  let arrives: Bool

  private var after: Double { energy.change?.after ?? Double(energy.reached) }

  private func percent(_ value: Double) -> String {
    (value / 100).formatted(.percent.precision(.fractionLength(0...2)).locale(.appLanguage))
  }

  /// Drawn like the level beat: the battery, its name, then its number under it.
  var body: some View {
    Stage(
      title: LocalizedStringResource(
        "Energy", table: "Session", comment: "A story screen's title: Energy rose.")
    ) {
      EnergyBattery(
        share: after / 100,
        from: arrives ? energy.change.map { $0.before / 100 } : nil, size: .object
      )
      .frame(width: height == .compact ? 96 : width == .regular ? 224 : 176)
    } readouts: {
      HStack {
        if let change = energy.change {
          Text(verbatim: percent(change.before))
          Image(systemName: "arrow.forward")
        }
        Text(verbatim: percent(after)).bold()
      }
      .accessibilityElement(children: .combine)
      .stageLabel()
      .monospacedDigit()
      .foregroundStyle(.mutedForeground)
    }
  }
}

// MARK: - Missions

private struct StoryMissionsScreen: View {
  let missions: StoryBeat.Missions
  let facts: StoryFacts

  var body: some View {
    let done = missions.offered.count(where: \.isDone)
    Stage(title: missions.completed.count == 1 ? oneDone : severalDone, objectSpeaks: true) {
      VStack(spacing: 12) {
        ForEach(Array(missions.offered.enumerated()), id: \.element.kind) { index, mission in
          let isNew = missions.completed.contains(mission.kind)
          HStack(spacing: 12) {
            Group {
              if mission.kind == .askBuddy {
                BuddyFace(kind: facts.buddy.kind, glasses: facts.buddy.glasses)
              } else if mission.kind == .challenge || mission.kind == .weeklyChallenge {
                TricksterCharacter(faceOnly: true)
              } else {
                KindMark(kind: mission.kind.learnKind)
              }
            }
            .frame(width: 24, height: 24)
            .padding(10)
            .background(Color.surface3, in: .circle)
            .accessibilityHidden(true)
            Text(mission.name(buddy: facts.buddyName))
              .typeStyle(.body.weight(isNew ? .semibold : .regular))
              .multilineTextAlignment(.leading)
              .frame(maxWidth: .infinity, alignment: .leading)
            if mission.isDone {
              Image(systemName: "checkmark.circle.fill")
                .foregroundStyle(.brainText)
                .accessibilityLabel(Text("Done", tableName: "Today"))
                .settles(delay: .beat + Double(index) * .stagger, from: isNew ? 0.5 : 1)
            } else {
              Image(systemName: "circle")
                .foregroundStyle(.mutedForeground)
                .accessibilityLabel(Text("Not done", tableName: "Mock"))
            }
          }
          .accessibilityElement(children: .combine)
        }
      }
      .frame(maxWidth: 384)
    } readouts: {
      HStack {
        Text("Today", tableName: "Progress")
        Text("\(done) of \(missions.offered.count)", tableName: "DesignSystem")
      }
      .stageLabel()
      .foregroundStyle(.mutedForeground)
    }
  }

  private var oneDone: String {
    String(
      localized: "Mission done", table: "Session",
      comment: "Under the name of the mission the task just finished.")
  }

  private var severalDone: String {
    String(
      localized: "\(missions.completed.count) missions done", table: "Session",
      locale: .appLanguage)
  }
}

// MARK: - Milestone

/// The buddy wearing what was just earned: a belt tied on, grown, or the new glasses. Glasses are
/// tried on until the learner chooses: worn shows a check, left for now takes them off.
private struct StoryMilestoneScreen: View {
  let beat: StoryBeat.MilestoneBeat
  let facts: StoryFacts
  let arrives: Bool
  let worn: Bool?

  private var isGlasses: Bool { beat.milestoneKind == "glasses" }

  var body: some View {
    let copy = MilestoneCopy(milestone: beat.milestone, buddy: facts.buddyName)

    let preview = String(localized: "Preview \(copy.title)", table: "Buddy")
    Stage(title: isGlasses && worn == nil ? preview : copy.title) {
      ZStack {
        StoryBuddy(
          look: look,
          reaction: arrives ? ActReaction(act: isGlasses ? .proud : .cheer, delay: .beat) : nil)

        if !isGlasses {
          StoryBurst()
        }
      }
    } readouts: {
      if isGlasses, worn == true {
        Label {
          Text(
            "Wearing them", tableName: "Session",
            comment:
              "Under the name of glasses the learner just earned, once they chose to put them on their buddy: the buddy wears them now. Beside a check mark."
          )
        } icon: {
          Image(systemName: "checkmark")
            .accessibilityHidden(true)
        }
        .typeStyle(.reading.weight(.medium))
        .foregroundStyle(.successText)
      } else if beat.milestoneKind == "belt", let threshold = beat.beltStartBrainPower {
        Text("\(threshold) Brain Power", tableName: "Session")
          .stageLabel()
          .monospacedDigit()
          .foregroundStyle(.brainText)
      } else if !copy.detail.isEmpty {
        Text(copy.detail)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)
      }
    }
  }

  private var look: BuddyLook {
    var look = facts.buddy

    if beat.milestoneKind == "belt", let belt = ProgressBelt(rawValue: beat.key) {
      look.belt = belt
    }
    if beat.milestoneKind == "buddyStage", let stage = BuddyStage(key: beat.key) {
      look = look.grown(to: stage)
    }
    if isGlasses, worn != false, let glasses = BuddyGlasses(rawValue: beat.key) {
      look.glasses = glasses
    }

    return look
  }
}

// MARK: - Certificate

private struct StoryCertificateScreen: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let facts: CertificateFacts

  var body: some View {
    Stage(title: title) {
      CertificateDrawing(facts: facts)
        .frame(width: height == .compact ? 160 : width == .regular ? 384 : 300)
        .shadow(color: .black.opacity(0.12), radius: 20, y: 18)
        .settles(from: 0.92)
    } readouts: {
      EmptyView()
    }
  }

  /// The sheet says whose it is and what it certifies, so the words say only what finished.
  private var title: String {
    switch facts.kind {
    case .languageLevel:
      String(
        localized: "\(facts.level ?? "") complete!", table: "Certificates",
        comment:
          "Title when the learner finished a level: a CEFR language level, such as B1, or a course's level, such as Beginner"
      )
    case .course:
      if let level = facts.courseLevel {
        String(
          localized: "\(String(localized: level.localizedTitle)) complete!",
          table: "Certificates",
          comment:
            "Title when the learner finished a level: a CEFR language level, such as B1, or a course's level, such as Beginner"
        )
      } else {
        String(
          localized: "Course complete!", table: "Certificates",
          comment: "Title when the learner finished a whole plan's course")
      }
    }
  }
}

// MARK: - Chapter

private struct StoryChapterScreen: View {
  let chapter: StoryBeat.Chapter
  let goalID: String?

  var body: some View {
    Stage(
      title: LocalizedStringResource(
        "Chapter finished", table: "Session",
        comment: "A story screen's title: the task finished a chapter.")
    ) {
      ChapterLine(lessons: chapter.lessons)
    } readouts: {
      VStack(spacing: 16) {
        Text(chapter.title)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.center)

        if let goalID {
          StoryChapterMap(goalID: goalID, chapter: chapter)
        }
      }
    }
  }
}

/// The finished chapter's map row, where the learner opens what it covered.
private struct StoryChapterMap: View {
  @Environment(MindMapsStore.self) private var store

  let goalID: String
  let chapter: StoryBeat.Chapter

  var body: some View {
    let map = store.map(goalId: goalID, chapterId: chapter.chapterId)

    if map.value?.status != .unavailable {
      MindMapRowContent(
        goalId: goalID, map: map, place: .finish, placeholder: Text(chapter.title),
        loadsMap: true
      )
      .padding(.horizontal, 16)
      .padding(.vertical, 12)
      .frame(maxWidth: 480, alignment: .leading)
      .overlay {
        RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
          .strokeBorder(Color.border)
      }
      .mindMapSaveVisit()
    }
  }
}

/// A finished chapter: its lessons as a line of checks that ends in a flag. Without a count the
/// line alone leads to the flag, so no lesson is drawn that wasn't counted.
private struct ChapterLine: View {
  let lessons: Int?

  var body: some View {
    let checks = min(lessons ?? 0, 6)

    HStack(spacing: 0) {
      ForEach(0..<checks, id: \.self) { _ in
        Image(systemName: "checkmark")
          .font(.system(size: 12, weight: .bold))
          .foregroundStyle(Color(.systemBackground))
          .frame(width: 28, height: 28)
          .background(.success, in: .circle)
        track
      }

      if checks == 0 {
        track
      }

      Image(systemName: "flag.fill")
        .font(.system(size: 30, weight: .semibold))
        .foregroundStyle(.successText)
        .frame(width: 40, height: 40)
        .settles(from: 0.5)

      if checks == 0 {
        Color.clear.frame(height: 2)
      }
    }
    .frame(maxWidth: 320)
    .padding(.horizontal, 8)
  }

  private var track: some View {
    Rectangle()
      .fill(.success)
      .frame(minWidth: 8, maxWidth: .infinity)
      .frame(height: 2)
  }
}

// MARK: - Week

private struct StoryWeekScreen: View {
  let week: StudiedWeek
  let ask: Binding<ReminderAsk>?

  var body: some View {
    Stage(title: title) {
      StageWeek(week: week, remindsTomorrow: ask != nil)
    } readouts: {
      if let ask {
        ReminderAskTime(ask: ask)
      }
    }
  }

  private var title: LocalizedStringResource {
    ask == nil
      ? week.title
      : LocalizedStringResource(
        "Same time tomorrow?", table: "Session",
        comment:
          "Title of the offer of a daily study reminder, after the learner's first lesson. Under it, the time of day they just studied."
      )
  }
}

// MARK: - Finished set

/// The set's stops as a line of checks running on to the next one's first stop, then only what it
/// earned.
private struct StorySetDoneScreen: View {
  let beat: StoryBeat.SetDone
  let arrives: Bool

  var body: some View {
    let counted = beat.stops.filter { $0.status != .skipped }
    Stage(title: beat.title ?? beat.stops.last?.kind.name ?? "", objectSpeaks: true) {
      StopsLine(
        stops: beat.stops.map { StopsLine.Stop($0.status.lineMark, kind: $0.kind.learnKind) }
          + [beat.nextKind].compactMap { $0.map { StopsLine.Stop(.later, kind: $0.learnKind) } },
        size: .large,
        label: Text("\(counted.count) of \(counted.count) done", tableName: "Session"),
        arrives: arrives
      )
      .frame(maxWidth: 480)
      .padding(.bottom, 16)
    } readouts: {
      if beat.lessonsDone > 0 || beat.brainPower > 0 {
        StageReadouts {
          if beat.lessonsDone > 0 {
            lessons
          }

          if beat.brainPower > 0 {
            StageBrainPower(points: beat.brainPower)
          }
        }
      }
    }
  }

  private var lessons: some View {
    let line = AttributedString(
      localized: "**\(beat.lessonsDone)** lessons done", table: "Session",
      comment:
        "What the learner just finished: the number in bold is drawn large, with the words small under it, like “3 lessons done”."
    )

    return StageReadout(label: Text(verbatim: line.aroundStrong.joined(separator: " "))) {
      Text(beat.lessonsDone, format: .number)
        .stageReadoutStyle()
        .foregroundStyle(Color(.foreground))
    }
    .accessibilityLabel(Text(verbatim: String(line.characters)))
  }
}

extension StoryBeat.SetDone.Stop.Status {
  fileprivate var lineMark: StopsLine.Stop.Mark {
    switch self {
    case .done: .done
    case .known: .known
    case .skipped: .skipped
    }
  }
}
