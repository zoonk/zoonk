import SwiftUI

private struct LearnThis: View {
  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.dismiss) private var dismiss
  let goal: String
  var closes = false
  var body: some View {
    Button {
      if closes { dismiss() }
      router.startGoal(SentGoal(words: goal), onboarding: onboarding)
    } label: {
      Text(
        "Learn this", tableName: "People",
        comment: "Start learning from what someone made or can do.")
    }.buttonStyle(.mainAction)
  }
}

struct PersonProjectScreen: View {
  @Environment(PeopleStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var report = false
  let item: PeopleStore.Item
  var body: some View {
    if session.account?.user.username?.lowercased() == item.name.lowercased() {
      OwnProjectScreen(id: item.id)
    } else {
      visitor
    }
  }

  private var visitor: some View {
    let read = store.project(item)
    return Group {
      switch read.state {
      case .loaded(let project): content(project)
      case .failed(.notFound), .empty: NotFoundView()
      case .failed: BrandPageFailure { await read.refresh() }
      default: PageLoading()
      }
    }.loads(read).id(session.authenticatedSession)
  }

  private func content(_ project: PeopleSchema.PublicProject) -> some View {
    let goal =
      project.line.map { line in
        String(
          localized: "Learn to do something like “\(project.title)”: \(line)", table: "People",
          comment: "A goal based on a project and its summary.")
      }
      ?? String(
        localized: "Learn to do something like “\(project.title)”", table: "People",
        comment: "A goal based on a project.")
    return ProjectDetails(
      title: project.title, image: project.imageUrl, words: project.about ?? project.line,
      link: project.link?.value1.url,
      skills: project.skills.map { skill in
        .init(
          id: skill.id, route: .personSkill(.init(name: item.name, id: skill.id)),
          label: PersonSkillLabel(
            name: personSkillName(skill.name, skill.targetLanguage),
            level: personSkillLevel(skill.level?.rawValue, skill.courseLevel?.rawValue),
            test: skill.test, lessons: skill.lessons))
      }, person: project.person
    ).bottomBar { LearnThis(goal: goal) }
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          Menu {
            if let url = URL(string: "https://zoonk.com")?.appending(
              path: "@\(item.name)/projects/\(item.id)")
            {
              ShareLink(item: url)
            }
            Button {
              report = true
            } label: {
              Text("Report", tableName: "People")
            }
          } label: {
            Label {
              Text("More", tableName: "People")
            } icon: {
              Image(systemName: "ellipsis")
            }
          }
        }
      }.presentsSheet(isPresented: $report) {
        PersonReport(name: project.title, username: item.name, project: item.id)
      }
  }
}

struct PersonSkillScreen: View {
  @Environment(PeopleStore.self) private var store
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  let item: PeopleStore.Item
  @Environment(SessionStore.self) private var session
  var asSheet = false

  var body: some View {
    if session.account?.user.username?.lowercased() == item.name.lowercased() {
      OwnPageScreen(tab: .skills, step: nil, skill: item.id)
    } else {
      visitor
    }
  }

  private var visitor: some View {
    let read = store.skill(item)
    return Group {
      switch read.state {
      case .loaded(let skill): content(skill)
      case .failed(.notFound), .empty: NotFoundView()
      case .failed: BrandPageFailure { await read.refresh() }
      default: PageLoading()
      }
    }.loads(read).toolbar {
      if asSheet {
        ToolbarItem(placement: .cancellationAction) {
          Button(role: .close, action: dismiss.callAsFunction)
        }
      }
    }
  }
  private func content(_ skill: PeopleSchema.PublicSkill) -> some View {
    let name = personSkillName(skill.name, skill.targetLanguage)
    let goal = String(
      localized: "Learn \(name)", table: "People", comment: "The new goal names the skill.")
    return ZoonkList {
      Section {
        HStack {
          HeroTitle(name)
          if skill.test != nil { Image(systemName: "checkmark").foregroundStyle(.success) }
        }.listRowSeparator(.hidden)
        if let test = skill.test {
          let day = PlanDate.format(test.testedOn, .sentence, today: test.testedOn, year: .always)
          let tested = String(
            localized: "Tested on \(day)", table: "People",
            comment: "The date a person passed a test.")
          FactSegments(
            [personSkillLevel(skill.level?.rawValue, skill.courseLevel?.rawValue), tested]
              .compactMap { $0 }
          ).foregroundStyle(
            .mutedForeground)
          if let questions = test.questions, questions > 0 {
            AccessibilityStack(spacing: 24) {
              LabeledContent {
                Text(questions, format: .number)
              } label: {
                Text(
                  "Questions", tableName: "People",
                  comment: "[count-label] Number of questions on a test.")
              }
              LabeledContent {
                Text(verbatim: "0")
              } label: {
                Text("Hints", tableName: "People", comment: "No hints on the test.")
              }
            }
          }
        } else if let lessons = skill.lessons {
          FactSegments(
            [
              personSkillLevel(skill.level?.rawValue, skill.courseLevel?.rawValue),
              planLessonCount(lessons.count),
              PlanDate.format(
                lessons.finishedOn, .sentence, today: lessons.finishedOn, year: .always),
            ].compactMap { $0 })
        }
      }
      if !skill.topics.isEmpty {
        Section {
          ForEach(skill.topics, id: \.self) { topic in Text(verbatim: topic) }
        } header: {
          SectionTitle(
            Text("What it covered", tableName: "People", comment: "Topics in this skill."))
        }
      }
      if !skill.roles.isEmpty || !skill.projects.isEmpty {
        Section {
          ForEach(skill.projects, id: \.id) { project in
            Button {
              if asSheet { dismiss() }
              router.open(.personProject(.init(name: item.name, id: project.id)))
            } label: {
              ProjectTile(title: project.title, line: project.line, url: project.imageUrl)
            }.tint(.primary)
          }
          ForEach(skill.roles, id: \.self) { role in
            PersonHeadline(value: role)
          }
        } header: {
          SectionTitle(
            Text(
              "Where \(skill.person.name) did it", tableName: "People",
              comment: "Where someone used a skill."))
        }
      }
    }.lonePage().bottomBar { LearnThis(goal: goal, closes: asSheet) }
  }
}

private struct ProjectDetails: View {
  struct Skill: Identifiable {
    let id: String
    let route: AppRoute
    let label: PersonSkillLabel
  }
  let title: String
  let image: String?
  let words: String?
  let link: String?
  let skills: [Skill]
  var person: PeopleSchema.PersonSummary?
  var hidden = false

  var body: some View {
    ProfileColumns(canSplit: image != nil) {
      if let image {
        Section {
          ProjectImage(url: image).aspectRatio(3 / 2, contentMode: .fit).listRowSeparator(.hidden)
        }
      }
    } details: {
      Section {
        if hidden { HiddenOnPage() }
        HeroTitle(title).listRowSeparator(.hidden)
        if let words { Text(verbatim: words).typeStyle(.body).listRowSeparator(.hidden) }
        if let link, let url = URL(string: link) { ProfileWebsite(url: url) }
      }
      if !skills.isEmpty {
        Section {
          ForEach(skills) { skill in PageLink(route: skill.route) { skill.label } }
        } header: {
          SectionTitle(
            Text("Skills in it", tableName: "People", comment: "Skills used to make this project."))
        }
      }
      if let person { Section { PersonRows(rows: [person]) } }
    }.barTitleAfterHero(title)
  }
}

struct OwnProjectScreen: View {
  @Environment(PeopleStore.self) private var store
  @Environment(\.dismiss) private var dismiss
  @State private var editing = false
  let id: String

  var body: some View {
    Group {
      if let page = store.own.value {
        if let project = page.projects.first(where: { $0.id == id }) {
          ProjectDetails(
            title: project.title, image: project.imageUrl, words: project.about ?? project.line,
            link: project.url,
            skills: page.skills.filter { project.skillIds.contains($0.id) }.map { skill in
              .init(
                id: skill.id, route: .ownPage(tab: .skills, skill: skill.id),
                label: PersonSkillLabel(
                  name: personSkillName(skill.name, skill.targetLanguage),
                  level: personSkillLevel(skill.level?.rawValue, skill.courseLevel?.rawValue),
                  test: skill.test, lessons: skill.lessons))
            }, hidden: !project.isShown
          )
          .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
              Button {
                editing = true
              } label: {
                Label {
                  Text("Edit", tableName: "People")
                } icon: {
                  Image(systemName: "pencil")
                }
              }
            }
          }
        } else {
          NotFoundView()
        }
      } else if store.own.lastReadFailed {
        BrandPageFailure { await store.own.refresh() }
      } else {
        PageLoading()
      }
    }.loads(store.own)
      .presentsSheet(
        isPresented: $editing,
        onDismiss: {
          if store.own.value?.projects.contains(where: { $0.id == id }) == false { dismiss() }
        }, content: { PageEditor(form: .project(id)) {} })
  }
}
