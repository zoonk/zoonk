import SwiftUI
import ZoonkSchoolsAPI

/// One skill of one student, with what they said about it. `name` is drawn at once.
struct StudentSkillPage: SchoolPage {
  let personID: String
  let skillID: String
  let name: String

  var failureScreen: FailureScreen { .classes }
  var screen: some View { StudentSkillScreen(page: self) }
}

private struct StudentSkillScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var changing: PathToChange?

  let page: StudentSkillPage

  var body: some View {
    let store = dependencies.teacher.paths
    let read = store.skills[.init(personID: page.personID, skillID: page.skillID)]
    let work = store.work[page.personID]

    Group {
      switch read.state {
      case .loaded(let skill): SeenSkill(skill: skill)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(page.name)
    .saysWhatWasDone()
    .bottomBar {
      if let give = read.value?.give, let put = way(give, work.value) {
        Button(action: put) {
          Text(
            "Put on the path", tableName: "Paths",
            comment: "[button] Gives a student activities on one skill, in their learning path.")
        }
        .buttonStyle(.outline)
      }
    }
    .loads(read, work)
    .presentsSheet(item: $changing) { ChangePathSheet(changing: $0) }
  }

  /// A path of its own for it, or one more thing on the one they're on. Nothing when that one is for it
  /// already.
  private func way(_ give: StudentSkill.GivePayload, _ work: StudentWork?) -> (() -> Void)? {
    guard let goal = give.openGoalId else {
      return {
        router.open(
          PathsPage(
            paths: PathsFor(
              classID: give.classId, classSubjectID: give.classSubjectId,
              personIDs: [page.personID], skillID: page.skillID)))
      }
    }
    guard goal != page.skillID,
      let path = work?.paths.first(where: {
        $0.classSubjectID == give.classSubjectId && !$0.isFinished
      })
    else { return nil }
    return {
      changing = PathToChange(
        path, classID: give.classId, personID: page.personID, skillID: page.skillID)
    }
  }
}

private struct SeenSkill: View {
  @ScaledMetric(relativeTo: .body) private var dot = 12.0

  let skill: StudentSkill

  var body: some View {
    let right = skill.answers.filter(\.isRight).count

    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 8) {
          PageHeader(Text(withSigns: skill.name))
          SkillCodes(codes: skill.codes)
        }
        .listBlock()
      }

      Section {
        VStack(spacing: 12) {
          HStack(spacing: 8) {
            ForEach(skill.answers, id: \.id) { AnswerDot(isRight: $0.isRight, side: 28) }
          }
          .accessibilityHidden(true)
          Text(verbatim: RightOf.words(right, of: skill.answers.count))
            .typeStyle(.meta.monospacedDigit())
            .foregroundStyle(.mutedForeground)
        }
        .frame(maxWidth: .infinity)
        .listBlock()
      }

      Section {
        ForEach(skill.answers, id: \.id) { answer in
          HStack(alignment: .firstTextBaseline, spacing: 14) {
            AnswerDot(isRight: answer.isRight, side: dot)
            VStack(alignment: .leading, spacing: 4) {
              Text(withSigns: answer.text).typeStyle(.reading)
              FactSegments(facts(of: answer))
                .typeStyle(.meta)
                .foregroundStyle(.mutedForeground)
            }
          }
          .padding(.vertical, 6)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(verbatim: words(of: answer)))
        }
      }
    }
  }

  /// What they said, what asked it and when: a practice goes by its day, since its name is the skill's
  /// own.
  private func facts(of answer: SaidAnswer) -> [String] {
    let work = answer.kind == .practice ? StopKind.practice.words : answer.title
    return [
      TrueFalseWords.savedAnswer(answer.said, format: answer.format, labels: .trueFalse),
      "\(work), \(SchoolDay.past(answer.answeredOn, today: skill.today))",
    ].compactMap(\.self)
  }

  private func words(of answer: SaidAnswer) -> String {
    let went =
      answer.isRight
      ? String(
        localized: "Right", table: "Paths", comment: "[answer-status] A question answered right.")
      : String(
        localized: "Wrong", table: "Paths", comment: "[answer-status] A question answered wrong.")
    return "\(went): " + ([answer.text] + facts(of: answer)).joined(separator: ", ")
  }
}

/// One answer: full when it was right, and an empty ring when it wasn't.
private struct AnswerDot: View {
  let isRight: Bool
  let side: CGFloat

  var body: some View {
    Group {
      if isRight {
        Circle().fill(.success)
      } else {
        Circle().strokeBorder(
          Color(.foreground).opacity(0.25), lineWidth: max(2, side * 0.11))
      }
    }
    .frame(width: side, height: side)
    .accessibilityHidden(true)
  }
}
