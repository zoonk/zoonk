import SwiftUI

struct SkillTestEnd: View {
  @Environment(PeopleStore.self) private var people
  @Environment(SessionStore.self) private var session
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @State private var showing = VisitRequest<PageIssue>()
  let test: SkillSitting
  let result: Components.Schemas.SkillTestResult

  var body: some View {
    Group {
      if result.passed, let id = result.skillId, let date = result.testedAt {
        passed(id, day: PlanDate.today(date))
      } else {
        missed
      }
    }.onVisitEnd { showing.leave() }
  }

  private func passed(_ id: String, day: String) -> some View {
    let person = people.own.value
    let user = session.account?.user
    let name = person?.name ?? user?.preferredName ?? ""
    let facts = [
      test.target.levelName,
      String(localized: "Tested", table: "People", comment: "A skill backed by a passed test."),
      PlanDate.format(day, .rowMonth, today: day, year: .always),
    ]
    return FillingScrollView(centersContent: true) {
      Stage(
        title: LocalizedStringResource("You passed", table: "SkillTest"), objectSpeaks: true
      ) {
        VStack(alignment: .leading, spacing: 24) {
          HStack {
            AccountAvatar(name: name, image: person?.photoUrl ?? user?.image, size: 28)
            Text(verbatim: name).typeStyle(.body)
          }
          HStack(spacing: 16) {
            Image(systemName: "checkmark").typeStyle(.section).foregroundStyle(.background).frame(
              width: 56, height: 56
            ).background(Color.success, in: .circle).settles(from: 0.92).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
              Text(verbatim: test.target.name(test.title)).typeStyle(.section)
              FactSegments(facts).typeStyle(.meta).foregroundStyle(.mutedForeground)
            }
          }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(20).overlay {
          RoundedRectangle(cornerRadius: 20).strokeBorder(.quaternary)
        }
        .multilineTextAlignment(.leading).readableColumn(416)
      } readouts: {
        EmptyView()
      }.scenePadding()
    }.bottomBar {
      if let issue = showing.outcome { PageIssueNote(issue: issue) }
      PracticeActionRow {
        PracticeSecondaryButton(
          title: LocalizedStringResource("Not now", table: "SkillTest"), icon: nil,
          isDisabled: showing.isRunning, action: router.dismissTask)
        PracticeMainButton(
          title: LocalizedStringResource("Show on my page", table: "SkillTest"),
          isBusy: showing.isRunning
        ) {
          showing.run {
            await people.save(
              .visibility(
                .init(id: id, isShown: true, replacesId: test.profileSkillId, section: .skills)))
          } then: { issue in
            if issue == nil { router.open(.ownPage(tab: .skills)) }
          }
        }
      }
    }
  }

  private var missed: some View {
    let skills = result.skills.filter { $0 != .unrecognized }
    let count = result.topics.isEmpty ? skills.count : result.topics.count
    return ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        VStack(alignment: .leading, spacing: 4) {
          Text(count, format: .number).typeStyle(.poster(72))
          if result.topics.isEmpty {
            if count == 1 {
              Text("skill to go", tableName: "SkillTest")
            } else {
              Text("skills to go", tableName: "SkillTest")
            }
          } else {
            if count == 1 {
              Text("topic to go", tableName: "SkillTest")
            } else {
              Text("topics to go", tableName: "SkillTest")
            }
          }
        }.typeStyle(.pageTitle).accessibilityElement(children: .combine)
        VStack(alignment: .leading, spacing: 14) {
          ForEach(result.topics, id: \.skillId) { topic in
            if let id = topic.lessonId {
              Button {
                router.open(.lesson(lessonId: id))
              } label: {
                topicRow(topic)
              }.tint(.primary)
            } else {
              topicRow(topic)
            }
            Divider()
          }
          if result.topics.isEmpty {
            ForEach(skills, id: \.self) { skill in
              switch skill {
              case .reading: Text("Reading", tableName: "SkillTest")
              case .listening: Text("Listening", tableName: "SkillTest")
              case .speaking: Text("Speaking", tableName: "SkillTest")
              case .writing: Text("Writing", tableName: "SkillTest")
              case .unrecognized: EmptyView()
              }
              Divider()
            }
          }
        }
        if let day = result.retryAt {
          HStack(spacing: 16) {
            DateLeaf(isoDate: PlanDate.today(day))
            VStack(alignment: .leading, spacing: 4) {
              Text("Your next try", tableName: "SkillTest").typeStyle(.rowTitle)
              Text("New questions", tableName: "SkillTest").typeStyle(.meta).foregroundStyle(
                .mutedForeground)
            }
          }
        }
      }.frame(maxWidth: .infinity, alignment: .leading).scenePadding().readableColumn(600)
    }.bottomBar {
      PracticeMainButton(title: LocalizedStringResource("Start learning", table: "SkillTest")) {
        if let lesson = result.topics.compactMap(\.lessonId).first {
          router.open(.lesson(lessonId: lesson))
        } else if let goal = result.goalId, learner.summary.value?.activeGoalID == goal {
          router.showRoot(of: .today)
        } else {
          let skill: String
          if case .language(let language) = test.target.choice {
            skill = Locale.current.languageName(language)
          } else {
            skill = test.title ?? ""
          }
          router.startGoal(
            SentGoal(
              words: String(
                localized: "Learn \(skill)", table: "People",
                comment: "What the learner wants to study.")), onboarding: onboarding)
        }
      }
    }
  }

  private func topicRow(_ topic: Components.Schemas.SkillTestTopic) -> some View {
    HStack {
      Text(verbatim: topic.name).typeStyle(.rowTitle)
      Spacer()
      if topic.lessonCount > 0 {
        Text(verbatim: planLessonCount(topic.lessonCount)).typeStyle(.meta).foregroundStyle(
          .mutedForeground)
      }
      if topic.lessonId != nil {
        Image(systemName: "chevron.forward").foregroundStyle(.mutedForeground)
      }
    }.contentShape(.rect)
  }
}
