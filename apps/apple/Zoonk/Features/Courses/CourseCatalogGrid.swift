import SwiftUI

struct CourseCatalogGrid: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @Environment(CourseCatalogStore.self) private var catalog
  @State private var space = PaneSpace(width: 0)

  let category: CourseCategory?
  let page: CourseCatalogPage
  let isAtHinge: Bool

  private static let minimumColumn = 240.0
  private static let spacing = 24.0

  var body: some View {
    Section {
      if usesColumns, let hinge = hingeColumns {
        // A list row per line of the grid: one row as tall as the whole grid draws nothing once
        // the text grows.
        ForEach(lines(of: hinge.count), id: \.lowerBound) { line in
          grid(page.courses[line], columns: hinge)
            .listRowInsets(.vertical, 0)
            .padding(.top, line.lowerBound == 0 ? 8 : Self.spacing / 2)
            .padding(.bottom, line.upperBound == page.courses.count ? 8 : Self.spacing / 2)
        }
        .listRowSeparator(.hidden)
      } else if usesColumns {
        grid(
          page.courses[...],
          columns: [
            GridItem(.adaptive(minimum: Self.minimumColumn), spacing: Self.spacing, alignment: .top)
          ]
        )
        .padding(.vertical, 8)
      } else {
        ForEach(page.courses) { course in
          cell(course, isColumn: false)
        }
      }
    } footer: {
      SectionFooter {
        if page.canLoadMore {
          CourseGridLoadMoreView(
            failure: courseGridLoadMoreFailure(catalog.loadMoreFailure),
            isLoading: catalog.isLoadingMore
          ) {
            await catalog.loadMoreCourses(category: category)
          }
        }
      }
    }
  }

  /// At a hinge each side's column is about a phone wide, so it keeps at any text size.
  private var usesColumns: Bool {
    horizontalSizeClass == .regular && (!isStacked || isAtHinge)
  }

  private var hingeColumns: [GridItem]? {
    space.columnsAroundHinge(minimum: Self.minimumColumn, spacing: Self.spacing)?.map {
      GridItem(.fixed($0.width), spacing: $0.spacing, alignment: .top)
    }
  }

  private func lines(of columns: Int) -> [Range<Int>] {
    stride(from: 0, to: page.courses.count, by: columns).map {
      $0..<min($0 + columns, page.courses.count)
    }
  }

  private func grid(_ courses: ArraySlice<CourseSummary>, columns: [GridItem]) -> some View {
    LazyVGrid(columns: columns, alignment: .leading, spacing: Self.spacing) {
      ForEach(courses) { course in
        cell(course, isColumn: true)
      }
    }
    .onGeometryChange(for: PaneSpace.self) {
      PaneSpace($0)
    } action: {
      space = $0
    }
  }

  @ViewBuilder
  private func cell(_ course: CourseSummary, isColumn: Bool) -> some View {
    if page.canLoadMore, course.id == page.courses.last?.id {
      link(course, isColumn: isColumn).task(
        id: CourseCatalogPaginationTaskID(
          cursor: page.nextCursor,
          isRefreshing: catalog.courses(category: category).isRefreshing)
      ) {
        guard !catalog.courses(category: category).isRefreshing else {
          return
        }

        await catalog.loadMoreCourses(category: category)
      }
    } else {
      link(course, isColumn: isColumn)
    }
  }

  @ViewBuilder
  private func link(_ course: CourseSummary, isColumn: Bool) -> some View {
    let destination = CourseDestination.course(CourseReference(course))
    let cell = CourseCell(
      course: course, isColumn: isColumn, showsSubject: course.subject != category)

    // The grid is one list row, and a row fires its links together, so each cell is a plain
    // button, which takes only its own taps.
    if isColumn {
      Button {
        router.push(destination)
      } label: {
        // A line of cards is one list cell, so each card is a group of its own.
        cell
          .layoutRow(.listGroup)
          .layoutBlock(.rows(.listGroup))
      }
      .buttonStyle(.plain)
    } else {
      NavigationLink(value: destination) { cell }
    }
  }
}

private struct CourseCatalogPaginationTaskID: Equatable {
  let cursor: String?
  let isRefreshing: Bool
}

private struct CourseCell: View {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  let course: CourseSummary
  let isColumn: Bool
  let showsSubject: Bool

  var body: some View {
    let layout =
      isColumn
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
      : AnyLayout(HStackLayout(alignment: .top, spacing: 12))

    layout {
      HStack(alignment: .top) {
        CourseMark(course)

        if isColumn {
          Spacer(minLength: 8)
          subjectLabel
        }
      }

      VStack(alignment: .leading, spacing: 4) {
        if isColumn {
          title
        } else {
          AccessibilityStack(alignment: .firstTextBaseline, spacing: 8, stackedSpacing: 4) {
            title
              .frame(maxWidth: .infinity, alignment: .leading)

            subjectLabel
          }
        }

        if let lead = firstSentence(course.promise) {
          Text(lead)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .lineLimit(dynamicTypeSize.isAccessibilitySize ? nil : 2)
            .layoutPart(.note, text: Text(lead))
        }

        if let length = courseLengthText(
          lessonCount: course.lessonCount, minutes: course.estimatedMinutes)
        {
          Text(length)
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .padding(.top, 2)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }

  private var title: some View {
    Text(course.title)
      .typeStyle(.body.weight(.semibold))
      .foregroundStyle(.primary)
      .fixedSize(horizontal: false, vertical: true)
      .layoutPart(.label, text: Text(course.title))
      // VoiceOver names the course before its flag and subject, which a column draws over it.
      .accessibilitySortPriority(1)
  }

  @ViewBuilder
  private var subjectLabel: some View {
    if showsSubject, let subject = course.subject {
      CourseSubjectLabel(subject: subject)
    }
  }
}

enum CourseGridLoadMoreFailure: Equatable {
  case network
  case unavailable
}

struct CourseGridLoadMoreView: View {
  let failure: CourseGridLoadMoreFailure?
  let isLoading: Bool
  let retry: @MainActor () async -> Void

  var body: some View {
    Group {
      if let failure {
        VStack(spacing: 10) {
          Label {
            failureDescription(failure)
          } icon: {
            Image(
              systemName: failure == .network
                ? "wifi.exclamationmark" : "exclamationmark.triangle")
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)

          Button {
            Task {
              await retry()
            }
          } label: {
            Text(
              "Try again",
              tableName: "Courses",
              comment: "Retries loading catalog content after a failure.")
          }
          .buttonStyle(.outline)
        }
      } else if isLoading {
        ProgressView()
          .accessibilityLabel(
            Text(
              "Loading more courses",
              tableName: "Courses",
              comment: "Accessibility status while the next course page loads."))
      }
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, 16)
  }

  @ViewBuilder
  private func failureDescription(_ failure: CourseGridLoadMoreFailure) -> some View {
    switch failure {
    case .network:
      Text(
        "Couldn't load more while offline.",
        tableName: "Courses",
        comment: "Message when another course page cannot load because the device is offline.")
    case .unavailable:
      Text(
        "Couldn't load more courses.",
        tableName: "Courses",
        comment: "Message when another course page cannot be loaded.")
    }
  }
}

private func courseGridLoadMoreFailure(
  _ failure: APIError?
) -> CourseGridLoadMoreFailure? {
  guard let failure else {
    return nil
  }

  return failure == .network ? .network : .unavailable
}
