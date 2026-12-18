#if DEBUG
  import SwiftUI

  /// `ZOONK_DEBUG_GALLERY=finished` (`finishedPlain`, `finishedRelated`): a finished goal's Today.
  /// `=duelLost`: a lost Trickster fight. `=examCalendar`: the exam date sheet's empty calendar,
  /// open on an offered date's month. `=reviewNext`: a Review as Today's tile and as Up next.
  /// `=switches`: a settings switch on and off. `=alphabet`: the Plan's path under a language's
  /// alphabet lesson, not yet skipped.
  enum DebugPlanStates {
    static let sections: Set<String> = [
      "finished", "finishedPlain", "finishedRelated", "duelLost", "examCalendar",
      "examCalendarToday", "reviewNext",
      "switches", "alphabet",
    ]

    @MainActor @ViewBuilder
    static func view(_ section: String) -> some View {
      switch section {
      case "finished", "finishedPlain", "finishedRelated":
        DebugFinishedToday(section: section)
      case "duelLost":
        DebugDuelLost()
      case "examCalendar", "examCalendarToday":
        DebugExamCalendar(offersDate: section == "examCalendar")
      case "reviewNext":
        DebugReviewNext()
      case "alphabet":
        DebugAlphabet()
      default:
        DebugSwitches()
      }
    }

    fileprivate static func offer(_ section: String) -> NextLevelOffer? {
      switch section {
      case "finished":
        debugDecode(
          #"{"goalId": "g", "kind": "level", "field": {"courseId": "1", "title": "Stock market"}, "level": "intermediate", "startedGoalId": null, "title": "Living on dividends"}"#
        )
      case "finishedRelated":
        debugDecode(
          #"{"courses": [{"courseId": "1", "title": "Personal finance"}, {"courseId": "2", "title": "Accounting"}], "goalId": "g", "kind": "related"}"#
        )
      default:
        nil
      }
    }
  }

  private struct DebugAlphabet: View {
    @State private var skip = VisitRequest<Bool>()

    var body: some View {
      ZoonkList {
        PageSection {
          PlanAlphabetRow(
            alphabet: debugDecode(#"{"lessonId": "l", "pending": true, "title": "Hiragana"}"#),
            goalId: "g", skip: skip)

          ForEach(1...2, id: \.self) { number in
            PathStageLabel(
              stage: PlanStage(
                chapters: [], end: nil, lessonsDone: 0, lessonsTotal: 8, number: number,
                state: number == 1 ? .current : .upcoming))
          }
        } header: {
          EmptyView()
        }
      }
    }
  }

  private struct DebugFinishedToday: View {
    let section: String
    @State private var showsWeek = false

    var body: some View {
      ZoonkList {
        Section {
          PageHeader(
            LocalizedStringResource("Today", table: "Today", comment: "Today tab's title"))
        }
        .sectionSpacing(0)

        TodayFinished(
          next: FinishedNext(offer: DebugPlanStates.offer(section)), busy: nil, failed: nil,
          start: { _ in })

        Section {
          WeekRow(week: DebugGoalNext.week, isOpen: $showsWeek) { EmptyView() }
        }
      }
      .bottomBar {
        if DebugPlanStates.offer(section)?.isOneStep == true {
          Button {
          } label: {
            Text(verbatim: "Keep going")
          }
          .buttonStyle(.mainAction)
        }
      }
      .navigationBarTitleDisplayMode(.inline)
    }
  }

  private struct DebugDuelLost: View {
    var body: some View {
      ScrollView {
        DuelShowdown(
          facts: DuelShowdownFacts(
            answered: 6, badge: false, brainPower: 40, correct: 3, outcome: .lost, passMark: 5,
            rematch: .open(planItemID: "debug")),
          buddy: BuddyLook(kind: .zu, belt: .blue, energy: 50), arrives: false,
          soundsEnabled: false)
      }
    }
  }

  private struct DebugExamCalendar: View {
    let offersDate: Bool
    @State private var picked: Date?

    var body: some View {
      let start = PlanDate.date(PlanDate.today()) ?? .now
      let offered = offersDate ? PlanDate.date("2027-11-14") ?? .now : start

      ZoonkList {
        Section {
          ExamCalendar(
            selection: $picked, month: offered,
            bounds: start.addingTimeInterval(86_400)...start.addingTimeInterval(3650 * 86_400))
        }
      }
      .navigationTitle(Text(verbatim: "Exam date"))
      .toolbarTitleDisplayMode(.inline)
    }
  }

  private struct DebugReviewNext: View {
    var body: some View {
      ZoonkList {
        Section {
          StopTile(stop: reviewStop)
        }

        Section {
          UpNextWords(stop: reviewStop)
        }
      }
    }

    private var reviewStop: GoalStop {
      debugDecode(
        """
        {"answeredShare": 0, "big": false, "blockId": null, "canSkip": true, "fullPaper": false,
          "key": "review:2026-12-10", "kind": "review", "lessonId": null, "minutes": 3,
          "number": null, "planItemId": null, "questions": 8, "sessionId": null, "status": "todo",
          "summary": null, "title": null, "wait": null}
        """)
    }
  }

  private struct DebugSwitches: View {
    @State private var on = true
    @State private var off = false

    var body: some View {
      ZoonkList {
        Section {
          SettingToggle(
            isOn: $on, title: Text(verbatim: "Daily push reminder"), systemImage: "bell")
          SettingToggle(
            isOn: $off, title: Text(verbatim: "Daily email reminder"), systemImage: "envelope")
        }
      }
    }
  }
#endif
