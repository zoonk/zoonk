import SwiftUI

struct AllCoursesView: View {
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
          supporting: hasCourses
            ? Text(
              "Start from a course, or tell Zoonk what you're getting ready for.",
              tableName: "Courses", comment: "The line under the catalog's title")
            : nil)
      }
      .sectionMargins(.trailing, leadingPageMargin)
      .sectionSpacing(.compact)

      GoalStartEntry(part: .box, goal: $goal, example: goalExample)
        .sectionMargins(.trailing, leadingPageMargin)

      if let counts = catalog.categoryCounts.value {
        Section {
          CourseCategorySelector(
            categories: populatedCategories(counts: counts, open: category),
            selection: $category)
        }
        .listRowBackground(Color.clear)
        .sectionMargins(.trailing, leadingPageMargin)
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
  }

  private var goalExample: LocalizedStringResource {
    Locale.current.language.languageCode?.identifier == "pt"
      ? LocalizedStringResource(
        "get ready for the ENEM", table: "Courses",
        comment:
          "An example goal a learner might type, shown only in Brazilian Portuguese: Brazil's national exam, with no date."
      )
      : LocalizedStringResource(
        "become a data analyst", table: "Courses",
        comment:
          "An example goal a learner might type, short enough to fit on one line beside a button. In Brazilian Portuguese: “virar analista de dados”."
      )
  }

  private var hasCourses: Bool {
    if case .empty = catalog.courses(category: category).state {
      return false
    }

    return true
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
        .listRowBackground(Color.clear)
        .accessibilityLabel(
          Text(
            "Loading courses", tableName: "Courses",
            comment: "Accessibility status while the course catalog loads."))
    case .loaded(let page):
      CourseCatalogGrid(category: category, page: page, isAtHinge: isAtHinge)
    case .empty:
      CourseCatalogEmptyView()
        .listRowBackground(Color.clear)
    case .failed(let failure):
      CatalogFailureRecoveryView(context: .catalog, failure: failure) {
        await catalog.courses(category: category).refresh()
      }
      .listRowBackground(Color.clear)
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
        "Write what you want to learn in the box above, and we'll build a plan for it.",
        tableName: "Courses",
        comment:
          "Under “No courses here yet” on a list of courses with nothing in it. “The box above” is the goal box at the top of the same page, where the visitor types what they want to learn and presses “Build my plan”."
      )
    }
    .lonePage()
  }
}
