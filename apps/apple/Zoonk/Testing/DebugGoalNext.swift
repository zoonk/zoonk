#if DEBUG
  import SwiftUI

  func debugDecode<Value: Decodable>(_ json: String) -> Value {
    try! JSONDecoder().decode(Value.self, from: Data(json.utf8))
  }

  /// The states of core's `goal-next.json`, `today.json` and `completion-stories.json` fixtures the
  /// galleries draw.
  enum DebugGoalNext {
    private static func stop(
      _ key: String, kind: String = "lesson", status: String = "todo", minutes: Int,
      title: String? = nil, summary: String? = nil, share: Double = 0, questions: Int? = nil,
      number: Int? = nil, wait: String? = nil, afterKey: String? = nil
    ) -> String {
      func quoted(_ text: String?) -> String { text.map { "\"\($0)\"" } ?? "null" }

      return """
        {"answeredShare": \(share), "big": false, "blockId": null, "canSkip": true,
          "fullPaper": \(kind == "mock"), "key": "\(key)", "kind": "\(kind)", "lessonId": null,
          "minutes": \(minutes), "number": \(number.map(String.init) ?? "null"), "planItemId": null,
          "questions": \(questions.map(String.init) ?? "null"), "sessionId": null,
          "status": "\(status)", "summary": \(quoted(summary)), "title": \(quoted(title)),
          "wait": \(quoted(wait)), "afterKey": \(quoted(afterKey))}
        """
    }

    private static func lessons(
      _ stops: [String], next: String, review: String? = nil
    ) -> NextSet {
      debugDecode(
        """
        {"exam": null, "following": {"lessons": 3, "title": "Picking dividend payers"},
          "nextKey": "\(next)", "review": \(review ?? "null"),
          "set": {"id": "set", "kind": "lessons", "stops": [\(stops.joined(separator: ","))],
            "title": "How shares work"}}
        """)
    }

    private static func owning(_ status: String) -> String {
      stop(
        "a", status: status, minutes: 5, title: "What you own when you buy a share",
        summary: "A share is a small piece of a company, with a say and a part of its profit.",
        share: status == "todo" ? 0 : 1)
    }

    private static func price(_ status: String, share: Double = 0) -> String {
      stop(
        "b", status: status, minutes: 6, title: "Where a price comes from",
        summary:
          "A price is what the last buyer and seller agreed on, which is why it moves all day.",
        share: share)
    }

    private static func dividends(_ status: String, share: Double = 0, wait: String? = nil)
      -> String
    {
      stop(
        "c", status: status, minutes: 5, title: "Why companies pay dividends",
        summary: "A company that earns more than it can use well sends part of it to its owners.",
        share: share, wait: wait)
    }

    private static let practice = stop("practice", kind: "practice", minutes: 4, questions: 6)

    static let firstSet = lessons([owning("todo"), price("todo"), dividends("todo")], next: "a")

    static let midSet = lessons(
      [owning("done"), price("todo"), dividends("todo"), practice], next: "b",
      review: stop(
        "review:2026-12-10", kind: "review", status: "later", minutes: 3, questions: 8,
        afterKey: "b"))

    static let underWay = lessons(
      [owning("done"), price("known", share: 1), dividends("active", share: 0.5), practice],
      next: "c")

    static let skipped = lessons(
      [owning("skipped"), price("todo"), dividends("todo", wait: "writing"), practice], next: "b")

    static let mockNext: NextSet = debugDecode(
      """
      {"exam": {"daysLeft": 23, "estimated": false, "name": "CGU"},
        "following": {"lessons": 3, "title": "Internal control"}, "nextKey": "mock", "review": null,
        "set": {"id": "set", "kind": "mock", "title": null,
          "stops": [\(stop("mock", kind: "mock", minutes: 240, questions: 120, number: 2))]}}
      """)

    static let testNext: NextSet = debugDecode(
      """
      {"exam": null, "following": null, "nextKey": "test", "review": null,
        "set": {"id": "set", "kind": "test", "title": null,
          "stops": [\(stop("test", kind: "test", minutes: 60, questions: 40, number: 1))]}}
      """)

    private static func days(studied: Set<Int>) -> String {
      (0..<7).map {
        #"{"date": "2026-12-\#(String(format: "%02d", 7 + $0))", "studied": \#(studied.contains($0))}"#
      }
      .joined(separator: ",")
    }

    static let week: StudiedWeek = debugDecode(
      #"{"today": "2026-12-11", "days": [\#(days(studied: [0, 1, 3]))]}"#)

    static let missions: [StudyMission] = debugDecode(
      """
      [{"detail": {"title": "Where a price comes from"}, "done": 0, "kind": "somethingNew",
        "opens": {"goalId": "g", "kind": "stop", "setId": "set", "stopKey": "b"}, "status": "todo",
        "total": 1},
       {"done": 1, "kind": "askBuddy", "opens": {"kind": "buddy"}, "status": "done", "total": 1},
       {"detail": {"count": 8}, "done": 0, "kind": "review",
        "opens": {"goalId": "g", "kind": "stop", "setId": "set", "stopKey": "review:2026-12-10"},
        "status": "todo", "total": 1}]
      """)

    static func week(asks: Bool) -> StoryBeat {
      debugDecode(
        """
        {"kind": "week", "id": "debug-week", "today": "2026-12-09",
          "days": [\(days(studied: asks ? [2] : [0, 2]))],
          "reminder": \(asks
            ? #"{"channel": "push", "time": "19:30", "timeZone": "\#(TimeZone.current.identifier)"}"#
            : "null")}
        """)
    }

    static func setDone(skips: Bool) -> StoryBeat {
      debugDecode(
        """
        {"kind": "setDone", "id": "debug-set", "brainPower": \(skips ? 60 : 86),
          "lessonsDone": \(skips ? 2 : 3), "nextKind": "lesson", "title": "How shares work",
          "stops": [{"kind": "lesson", "status": "done"},
            {"kind": "lesson", "status": "\(skips ? "known" : "done")"},
            {"kind": "lesson", "status": "done"},
            {"kind": "practice", "status": "\(skips ? "skipped" : "done")"}]}
        """)
    }

    static func nextLevel(round: Int) -> StoryBeat {
      let offers = [
        #"{"goalId": "g", "kind": "level", "level": "intermediate", "startedGoalId": null, "title": "Living on dividends"}"#,
        #"{"from": "B1", "goalId": "g", "kind": "aim", "to": "B2"}"#,
        #"{"courses": [{"courseId": "1", "title": "Personal finance"}, {"courseId": "2", "title": "Accounting"}], "goalId": "g", "kind": "related"}"#,
      ]
      return debugDecode(
        #"{"kind": "nextLevel", "id": "debug-next", "offer": \#(offers[round % offers.count])}"#)
    }
  }

  private struct DebugSetList: View {
    let next: NextSet

    var body: some View {
      ForEach(next.stops) { stop in
        if stop.key == next.nextKey {
          StopTile(stop: stop)
        } else {
          StopRow(stop: stop)
        }
      }

      if let following = next.following {
        FollowingRow(following: following)
      }
    }
  }

  /// A goal's set as Today lists it, with the missions and the week under it.
  struct DebugTodaySet: View {
    @State private var showsMissions = false
    @State private var showsWeek = false

    private let next = DebugGoalNext.midSet

    var body: some View {
      ZoonkList {
        PageHeader(Text(verbatim: "Today"))

        Section {
          SetMeter(stops: next.set.stops, nextKey: next.nextKey)
            .listRowSeparator(.hidden)
          DebugSetList(next: next)
        } header: {
          SectionTitle(Text(verbatim: next.set.title ?? ""))
        }

        Section {
          MissionsRow(missions: DebugGoalNext.missions, isOpen: $showsMissions) { _ in }
          WeekRow(week: DebugGoalNext.week, isOpen: $showsWeek) { EmptyView() }
        }
      }
      .navigationBarTitleDisplayMode(.inline)
    }
  }

  /// Every state of the set's pieces.
  struct DebugSetSections: View {
    var body: some View {
      section("setUnderWay", "Set: one known, one under way", DebugGoalNext.underWay)
      section("setSkipped", "Set: one skipped, one being written", DebugGoalNext.skipped)
      section("setMock", "Set: a mock exam", DebugGoalNext.mockNext)
      section("setTest", "Set: a test", DebugGoalNext.testNext)

      Section {
        VStack(spacing: 40) {
          UpNextLine(next: DebugGoalNext.firstSet)
          UpNextLine(next: DebugGoalNext.underWay)
          UpNextLine(next: DebugGoalNext.skipped, state: .waiting)
        }
      } header: {
        SectionTitle(Text(verbatim: "Stops lines"))
      }
      .id("stopsLines")
    }

    private func section(_ id: String, _ title: String, _ next: NextSet) -> some View {
      Section {
        SetMeter(stops: next.set.stops, nextKey: next.nextKey)
          .listRowSeparator(.hidden)
        DebugSetList(next: next)
      } header: {
        SectionTitle(Text(verbatim: title))
      }
      .id(id)
    }
  }
#endif
