import SwiftUI

struct AllCoursesView: View {
  @Environment(AppRouter.self) private var router
  @Environment(CourseCatalogStore.self) private var catalog
  /// iPhone Duo keeps the box and the categories on the page before the hinge, flat or folded; nil
  /// elsewhere.
  @State private var leadingPageMargin: CGFloat?
  @State private var goal = SentGoal(words: "")

  @Binding var category: CourseCategory?

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          catalogTitle(category),
          supporting: category == nil && hasCourses
            ? Text(
              "Start from a course, or tell Zoonk what you’re getting ready for.",
              tableName: "Courses", comment: "The line under the catalog's title")
            : nil)
      }
      .sectionTrailingMargin(leadingPageMargin)
      .sectionSpacing(.compact)

      GoalStartEntry(part: .box, goal: $goal, example: subjectGoalExample(category))
        .sectionTrailingMargin(leadingPageMargin)

      if let counts = catalog.categoryCounts.value {
        Section {
          CourseCategorySelector(
            categories: populatedCategories(counts: counts, open: category),
            selection: $category)
        }
        .sectionTrailingMargin(leadingPageMargin)
      }

      CatalogCourses(category: category, isAtHinge: leadingPageMargin != nil)
    }
    // Section margins count from the list's whole bounds, which run under the vertical bar.
    .onGeometryChange(for: CGFloat?.self) { proxy in
      PaneSpace(proxy).hinge.map {
        proxy.size.width - $0.lowerBound + proxy.safeAreaInsets.trailing
      }
    } action: {
      leadingPageMargin = $0
    }
    .loads(catalog.courses(category: category), catalog.categoryCounts)
    .pinnedStart {
      Button {
        let words = goal.words.trimmingCharacters(in: .whitespacesAndNewlines)
        router.open(.startGoal(goal: words.isEmpty ? nil : words))
      } label: {
        Text(
          "Build my plan", tableName: "Onboarding",
          comment: "Sends the typed goal to start building a plan")
      }
    }
  }

  private var hasCourses: Bool {
    if case .empty = catalog.courses(category: category).state {
      return false
    }

    return true
  }
}

/// Main's `getSubjectGoal`: the box's example is about the open subject, so a page of law courses
/// never suggests learning Spanish. With no subject open, main's Explore courses example.
private func subjectGoalExample(_ category: CourseCategory?) -> LocalizedStringResource {
  switch category {
  case .arts:
    LocalizedStringResource(
      "learn to draw people", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .business:
    LocalizedStringResource(
      "get my first 10 customers", table: "Courses",
      comment:
        "The goal box's example after “I want to” on the Business courses page. Each language shows its own learners' example here, not a translation: in Brazilian Portuguese “conseguir meus primeiros 10 clientes”."
    )
  case .communication:
    LocalizedStringResource(
      "speak with confidence in meetings", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .culture:
    LocalizedStringResource(
      "understand the world’s religions", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .economics:
    LocalizedStringResource(
      "understand why prices go up", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .engineering:
    LocalizedStringResource(
      "understand how bridges stay up", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .exams:
    LocalizedStringResource(
      "get ready for the SAT", table: "Courses",
      comment:
        "The goal box's example after “I want to” on the Exams courses page. Each language shows its own learners' example here, not a translation, naming an exam its learners take: in Brazilian Portuguese “passar no concurso do INSS”."
    )
  case .geography:
    LocalizedStringResource(
      "understand how climate zones work", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .health:
    LocalizedStringResource(
      "understand nutrition labels", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .history:
    LocalizedStringResource(
      "understand the Cold War", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .languages, nil:
    LocalizedStringResource(
      "speak Spanish to live in Mexico City", table: "Courses",
      comment:
        "The goal box's example after “I want to” on Explore courses and the Languages courses page. Each language shows its own learners' example here, not a translation, naming a language its learners want: in Brazilian Portuguese “falar inglês para morar em Londres”."
    )
  case .law:
    LocalizedStringResource(
      "understand how contracts work", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .math:
    LocalizedStringResource(
      "pass my linear algebra exam", table: "Courses",
      comment:
        "The goal box's example after “I want to” on the Math courses page. Each language shows its own learners' example here, not a translation: in Brazilian Portuguese “passar na prova de álgebra linear”."
    )
  case .science:
    LocalizedStringResource(
      "understand quantum physics", table: "Courses",
      comment:
        "The goal box's example after “I want to” on the Science courses page. Each language shows its own learners' example here, not a translation: in Brazilian Portuguese “entender física quântica”."
    )
  case .society:
    LocalizedStringResource(
      "understand how elections work", table: "Courses",
      comment:
        "A subject page's example goal, shown greyed out in the goal box after its lead “I want to”, as something a visitor could type. Write a goal a real learner of this subject would type there, reading naturally after your language's own “I want to” (same verb form, lowercase where your language allows), in plain words with no deadline. It doesn't have to be a word-for-word translation."
    )
  case .tech:
    LocalizedStringResource(
      "become a data analyst", table: "Courses",
      comment:
        "The goal box's example after “I want to” on the Technology courses page. Each language shows its own learners' example here, not a translation: in Brazilian Portuguese “virar analista de dados”."
    )
  }
}

/// An empty category would only point back to the box above. The open one stays listed, so the
/// row always says where it is.
func populatedCategories(
  counts: CourseCategoryCounts, open: CourseCategory?, locale: Locale = .current
) -> [CourseCategory] {
  localizedCourseCategories(locale: locale).filter { category in
    (counts.counts[category] ?? 0) > 0 || category == open
  }
}

private struct CatalogCourses: View {
  @Environment(CourseCatalogStore.self) private var catalog

  let category: CourseCategory?
  let isAtHinge: Bool

  var body: some View {
    switch catalog.courses(category: category).state {
    case .idle, .loading:
      ProgressView()
        .frame(maxWidth: .infinity)
        .accessibilityLabel(
          Text(
            "Loading courses", tableName: "Courses",
            comment: "Accessibility status while the course catalog loads."))
    case .loaded(let page):
      CourseCatalogGrid(category: category, page: page, isAtHinge: isAtHinge)
    case .empty:
      CourseCatalogEmptyView()
    case .failed(let failure):
      CatalogFailureRecoveryView(context: .catalog, failure: failure) {
        await catalog.courses(category: category).refresh()
      }
    }
  }
}

private struct CourseCatalogEmptyView: View {
  var body: some View {
    StateMessage {
      Label {
        Text("No courses here yet", tableName: "Courses")
      } icon: {
        Image(systemName: "pencil.line")
      }
    } description: {
      Text(
        "Write what you want to learn in the box above, and we’ll build a plan for it.",
        tableName: "Courses",
        comment:
          "Under “No courses here yet” on a list of courses with nothing in it. “The box above” is the goal box at the top of the same page, where the visitor types what they want to learn and presses “Build my plan”."
      )
    }
    .lonePage()
  }
}
