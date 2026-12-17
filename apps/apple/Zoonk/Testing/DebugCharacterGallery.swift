#if DEBUG
  import SwiftUI

  /// `ZOONK_DEBUG_CHARACTERS=story` opens a task's story instead, every screen it can earn: a won
  /// duel (a new rim at 5 and 25 wins), a level, Energy, the missions, a milestone (a new one each
  /// round), the certificates the local API serves for the codes in `ZOONK_DEBUG_CERTIFICATES`
  /// (comma-separated), a chapter, a finished set, the next level (each offer in turn) and Up next.
  /// `=week` starts at the week's rings with the reminder's ask, `=blockDone` and `=nextLevel` at
  /// theirs, `=upNext` at Up next. `=stages` walks the plan's stage screens: a lesson filling its
  /// part, a finished block, a stage won by a practice, a fight that wins one and a fight lost.
  /// Also a launch argument (`-ZOONK_DEBUG_CHARACTERS story`).
  struct DebugCharacterGallery: ViewModifier {
    private let mode = debugLaunchValue("ZOONK_DEBUG_CHARACTERS")

    func body(content: Content) -> some View {
      if let mode {
        content.fullScreenCover(isPresented: .constant(true)) {
          Group {
            if let start = StoryPreview.Start(rawValue: mode) {
              StoryPreview(start: start)
            } else {
              Gallery()
            }
          }
          .zoonkStyles()
          .layoutFrame(isApp: false)
        }
      } else {
        content
      }
    }
  }

  private let kinds: [BuddyKind] = [.zu, .noodle, .beep, .otto]
  private let glasses: [BuddyGlasses] = [.round, .star, .aviator, .catEye, .retro, .monocle]

  private struct Gallery: View {
    @State private var kind = BuddyKind.zu
    @State private var buddyCue: ActCue<BuddyAct>?
    @State private var tricksterCue: ActCue<TricksterAct>?
    @State private var cues = 0

    var body: some View {
      NavigationStack {
        List {
          Section {
            Picker(selection: $kind) {
              ForEach(kinds, id: \.self) { Text(verbatim: $0.rawValue).tag($0) }
            } label: {
              Text(verbatim: "Buddy")
            }
            .pickerStyle(.segmented)

            BuddyCharacter(look: BuddyLook(kind: kind, belt: .blue, energy: 50), cue: buddyCue)
              .frame(height: 200)
              .frame(maxWidth: .infinity)

            ActButtons(acts: BuddyAct.allCases) { act in
              cues += 1
              buddyCue = ActCue(id: cues, act: act)
            }
          } header: {
            Text(verbatim: "Acts")
          }

          Section {
            HStack {
              ForEach([ProgressBelt.yellow, .green, .black], id: \.self) { belt in
                BuddyCharacter(look: BuddyLook(kind: kind, belt: belt, energy: 50))
              }
            }
            .frame(height: 110)
          } header: {
            Text(verbatim: "Stages: baby (yellow), young (green), adult (black)")
          }

          Section {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 4)) {
              ForEach(BuddyExpression.allCases, id: \.self) { expression in
                VStack {
                  BuddyCharacter(look: BuddyLook(kind: kind, belt: .red), expression: expression)
                    .frame(height: 72)
                  Text(verbatim: "\(expression)").typeStyle(.small)
                }
              }
            }
          } header: {
            Text(verbatim: "Expressions")
          }

          Section {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible()), count: 6)) {
              ForEach(glasses, id: \.self) { pair in
                BuddyCharacter(look: BuddyLook(kind: kind, glasses: pair), crop: .face)
                  .frame(height: 48)
              }
            }
            Label {
              Text(verbatim: "Face at text size")
            } icon: {
              BuddyFace(kind: kind)
            }
          } header: {
            Text(verbatim: "Glasses, cropped to the face")
          }

          Section {
            HStack {
              BuddyCharacter(look: BuddyLook(kind: kind, energy: 10))
              BuddyCharacter(look: BuddyLook(kind: kind, energy: 50))
              BuddyCharacter(look: BuddyLook(kind: kind, energy: 95))
            }
            .frame(height: 110)
          } header: {
            Text(verbatim: "Energy: napping, awake, glowing")
          }

          Section {
            HStack {
              TricksterCharacter()
              TricksterCharacter(beaten: true)
              TricksterCharacter(won: true, cracks: 2)
            }
            .frame(height: 120)

            TricksterCharacter(cracks: 1, cue: tricksterCue)
              .frame(height: 200)
              .frame(maxWidth: .infinity)

            ActButtons(acts: TricksterAct.allCases) { act in
              cues += 1
              tricksterCue = ActCue(id: cues, act: act)
            }

            // Main's gallery take: the challenge's result, smug at first, then beaten.
            Button {
              Task {
                cues += 1
                tricksterCue = ActCue(id: cues, act: .smug)
                try? await Task.sleep(for: .seconds(TricksterAct.smug.act.duration + 0.7))
                cues += 1
                tricksterCue = ActCue(id: cues, act: .defeat)
              }
            } label: {
              Text(verbatim: "Smug, then defeated")
            }
            .buttonStyle(.bordered)
          } header: {
            Text(verbatim: "The Trickster")
          }
        }
        .navigationTitle(Text(verbatim: "Characters"))
      }
    }
  }

  private struct ActButtons<Act: Hashable>: View {
    let acts: [Act]
    let play: (Act) -> Void

    var body: some View {
      ScrollView(.horizontal) {
        HStack {
          ForEach(acts, id: \.self) { act in
            Button {
              play(act)
            } label: {
              Text(verbatim: "\(act)")
            }
            .buttonStyle(.bordered)
          }
        }
      }
    }
  }

  private struct StoryPreview: View {
    enum Start: String { case story, week, blockDone, nextLevel, upNext, stages }

    let start: Start

    @Environment(CertificatesStore.self) private var store
    @State private var round = 0

    private let milestones = [
      Milestone(id: "debug-belt", key: "orange", kind: "belt"),
      Milestone(id: "debug-stage", key: "adult", kind: "buddyStage"),
      Milestone(id: "debug-glasses", key: "aviator", kind: "glasses"),
      Milestone(id: "debug-black-belt", key: "black", kind: "belt"),
      Milestone(id: "debug-new-glasses", key: "heart", kind: "glasses"),
    ]
    /// The challenges won once each round's duel counted.
    private let wins = [5, 1, 25, 8]

    private let codes =
      (debugLaunchValue("ZOONK_DEBUG_CERTIFICATES") ?? "")
      .split(separator: ",").map(String.init)

    private static let missions: DayResult.MissionMoment = debugDecode(
      """
      {"completed": ["review"],
        "missions": [
          {"done": 1, "kind": "review", "status": "done", "total": 1},
          {"done": 0, "kind": "somethingNew", "status": "todo", "total": 1},
          {"done": 0, "kind": "askBuddy", "status": "todo", "total": 1}]}
      """)

    /// Core's story gives the level the learner's Brain Power; the fallback from a result's
    /// fields can't.
    private static func coreLevel(_ beat: StoryBeat) -> StoryBeat {
      guard case .level(let level) = beat else { return beat }
      return .level(
        StoryBeat.Level(id: level.id, brainPower: 1240, color: level.color, level: level.level))
    }

    var body: some View {
      let certificates = codes.compactMap { store.certificate(code: $0)?.facts }
      let day = DayResult(
        ceremony: milestones[round % milestones.count], certificates: certificates,
        missionMoment: Self.missions,
        reached: DayResult.Reached(
          energy: 80, level: .init(brainPower: 1240, color: "yellow", level: 3)))
      let done = StoryBeat.Done(
        id: "debug-done-\(round)", brainPower: 24, correct: round.isMultiple(of: 2) ? 3 : 7,
        total: 9, netScore: nil, taskKind: .learn)

      let duel = StoryBeat.DuelOutcome(
        id: "debug-duel-\(round)", answered: 5, badgeId: "debug-badge", brainPower: 40, correct: 4,
        outcome: "won", passMark: 4, wins: wins[round % wins.count])

      let earned = StoryBeat.earned(
        from: day, chapter: ("debug-chapter", "Why prices move"), id: "debug-\(round)"
      ).map(Self.coreLevel)
      let beats =
        [.duelOutcome(duel), .done(done), DebugGoalNext.week(asks: round == 0)] + earned
        + [
          DebugGoalNext.blockDone(skips: !round.isMultiple(of: 2)),
          DebugGoalNext.nextLevel(round: round),
        ]
      let shown =
        start == .stages
        ? Self.stageBeats(round: round)
        : Array(beats.drop { start != .story && $0.screen != start.rawValue })

      NavigationStack {
        Story(
          beats: Array(shown), rematch: start == .stages ? .open(planItemID: "debug-fight") : nil,
          live: true,
          end: { end in AnyView(upNext(end)) }, onDone: { round += 1 }
        )
        .id(round)
        .navigationBarTitleDisplayMode(.inline)
        .taskClose {
          Button(role: .close) { round += 1 }
        }
      }
      .loads(store.list)
    }

    /// The stage screens, with the numbers main's pictures show.
    private static func stageBeats(round: Int) -> [StoryBeat] {
      let trickster = PathStageEnd(kind: .trickster, planItemId: nil, state: .todo)
      let won = StoryBeat.WonStage(
        brainPower: 450, lessonsDone: 9,
        next: .init(lessons: 5, number: 2, title: "Reading a quote"), number: 1)

      return [
        .done(
          StoryBeat.Done(
            id: "debug-stage-done-\(round)", brainPower: 12, correct: 3, total: 3, netScore: nil,
            taskKind: .learn,
            stage: .init(
              before: 2,
              stage: PathStage(end: trickster, lessonsDone: 3, lessonsTotal: 9, number: 1)))),
        DebugGoalNext.blockDone(skips: false),
        .stageWon(StoryBeat.StageWon(id: "debug-stage-won-\(round)", stage: won)),
        .duelOutcome(
          StoryBeat.DuelOutcome(
            id: "debug-duel-won-\(round)", answered: 7, badgeId: nil, brainPower: 450, correct: 6,
            outcome: "won", passMark: 5, wins: 1, completes: won)),
        .duelOutcome(
          StoryBeat.DuelOutcome(
            id: "debug-duel-lost-\(round)", answered: 7, badgeId: nil, brainPower: 0, correct: 0,
            outcome: "lost", passMark: 5, wins: nil)),
      ]
    }

    private func upNext(_ end: StoryEnd) -> some View {
      let next = round.isMultiple(of: 2) ? DebugGoalNext.midBlock : DebugGoalNext.mockNext

      return ZoonkList {
        if let stop = next.next {
          Section {
            UpNextWords(
              stop: stop, title: stop.kind == .practice ? next.block.title : nil
            )
            .stageStartRoom()
          }
        }
      }
      .bottomBar {
        if let stop = next.next {
          UpNextActions(stop: stop, back: end.back) { round += 1 }
        }
      }
      .taskProgressBar(end.dots)
    }
  }
#endif
