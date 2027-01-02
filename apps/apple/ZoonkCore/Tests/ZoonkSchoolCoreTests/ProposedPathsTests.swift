import Testing
import ZoonkSchoolCore

@Suite("The paths a teacher is about to give")
struct ProposedPathsTests {
  @Test("Only rows with everything written are given, and the rest say what to make")
  func givesWhatIsReady() {
    let paths = ProposedPaths(
      needsPlan: false,
      rows: [
        row("a", "b", stops: [lesson("1"), practice("x")]),
        row("c", stops: [lesson("2", .missing), practice("y", .missing)]),
        row("d", stops: [lesson("2", .missing)]),
      ])

    #expect(paths.ready.map(\.id) == ["math:a"])
    // The second lesson is asked for once, though two rows wait for it.
    #expect(paths.next == .make(2, ready: 1))
    #expect(paths.missing.map(\.topicIDs) == [["topic 2"]])
    #expect(paths.missing.map(\.skillIDs) == [["y"]])
  }

  @Test("What's being made holds its row back, and isn't asked for again")
  func waitsForWhatIsBeingMade() {
    let paths = ProposedPaths(
      needsPlan: false,
      rows: [row("a", "b", stops: [lesson("1")]), row("c", stops: [lesson("2", .making)])])

    #expect(paths.isMaking)
    #expect(paths.missing.isEmpty)
    #expect(paths.next == .give(students: 2))
  }

  @Test("A school with no plan makes nothing, and still gives what's written")
  func givesWithNoPlan() {
    let paths = ProposedPaths(
      needsPlan: true,
      rows: [row("a", stops: [lesson("1")]), row("b", stops: [lesson("2", .missing)])])

    #expect(paths.next == .give(students: 1))
  }

  @Test("Leaving out the activity nobody wrote makes its row one to give")
  func takesOutWhatIsMissing() {
    let missing = lesson("2", .missing)
    var paths = ProposedPaths(
      needsPlan: false, rows: [row("a", stops: [missing, practice("x")])])

    paths.takeOut(missing, of: paths.rows[0])
    #expect(paths.next == .give(students: 1))
    #expect(!paths.rows[0].canTakeOut)

    paths.add(missing, to: paths.rows[0])
    #expect(paths.rows[0].stops.map(\.id) == ["x", "2"])
    #expect(paths.next == .make(1, ready: 0))
  }

  @Test("One of a few with a path of their own changes it alone")
  func splits() {
    var paths = ProposedPaths(
      needsPlan: false, rows: [row("a", "b", "c", stops: [lesson("1"), practice("x")])])

    // The row goes by another name once its first student leaves it.
    paths.split("a", from: paths.rows[0])
    #expect(paths.rows.map(\.id) == ["math:b", "math:a"])

    paths.takeOut(practice("x"), of: paths.rows[1])
    #expect(paths.rows.map { $0.stops.count } == [2, 1])
    #expect(paths.next == .give(students: 3))

    paths.replace(paths.rows[0], with: [])
    #expect(paths.next == .give(students: 1))
  }

  @Test("A path isn't offered a lesson it has, or a practice still ahead on it")
  func adds() {
    let given = [
      GivenStop(
        id: "1", kind: .practice, title: "", picture: nil, lessonID: nil, skillID: "x",
        isDone: true, isOpened: true),
      GivenStop(
        id: "2", kind: .lesson, title: "", picture: nil, lessonID: "lesson 1", skillID: "x",
        isDone: false, isOpened: false),
      GivenStop(
        id: "3", kind: .practice, title: "", picture: nil, lessonID: nil, skillID: "y",
        isDone: false, isOpened: false),
    ]
    let found = [
      lesson("1"), lesson("2"), lesson("3", .missing), practice("x"), practice("y"),
    ]

    #expect(given.additions(from: found).map(\.id) == ["2", "x"])
    #expect((given + given).additions(from: found).isEmpty)
  }

  @Test("A path is explained by the work where the most of it went wrong")
  func explains() {
    #expect(mostMissed(["a1", "b1", "b2", "c1", "c2"]) { String($0.prefix(1)) } == ["b1", "b2"])
  }

  // MARK: What they're made of

  private func row(_ students: String..., stops: [ProposedStop]) -> ProposedPath {
    ProposedPath(
      age: 12, gradeKey: "7", classSubjectID: "math",
      goal: .init(id: "goal", name: "Goal", picture: nil), goals: [], stops: stops, more: [],
      students: students.map {
        .init(
          personID: $0, enrollmentID: $0, name: .init(full: $0, initials: $0, kept: $0, short: $0))
      })
  }

  private func lesson(_ id: String, _ state: ProposedStop.State = .ready) -> ProposedStop {
    ProposedStop(
      id: id, kind: .lesson, title: id, picture: nil, state: state, topicID: "topic \(id)",
      questionIDs: [], lessonID: state == .ready ? "lesson \(id)" : nil, minutes: 6, skillID: "s")
  }

  private func practice(_ skill: String, _ state: ProposedStop.State = .ready) -> ProposedStop {
    ProposedStop(
      id: skill, kind: .practice, title: skill, picture: nil, state: state, topicID: nil,
      questionIDs: [], lessonID: nil, minutes: nil, skillID: skill)
  }
}

@Suite("What a class's students open on")
struct StudentCoversTests {
  @Test("Whoever gives sees who needs a path first, then two mistakes several made alike")
  func forWhoeverGives() {
    let covers = covers(needs: [["c", "a"], ["a"]], mayGive: true)

    #expect(covers.needAHand == ["a", "c"])
    #expect(covers.groups == ["one mistake", "another mistake"])
    #expect(covers.count == 3)
  }

  @Test("Whoever may not give has no paths to see, and every group")
  func forWhoeverDoesNot() {
    let covers = covers(needs: [], mayGive: false)

    #expect(covers.groups == ["no mistake alike", "one mistake", "another mistake"])
  }

  private func covers(needs: [[String]], mayGive: Bool) -> StudentCovers<String> {
    StudentCovers(
      students: ["a", "b", "c"], needs: needs,
      groups: ["no mistake alike", "one mistake", "another mistake", "a third mistake"],
      mayGive: mayGive, isOneMistake: { $0 != "no mistake alike" })
  }
}
