import SwiftUI

/// Main's `LessonRow`: people look for its title, so that leads, and the picture stays small.
struct CompanyLessonRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @ScaledMetric(relativeTo: .body) private var side = 48.0

  let course: CompanyCourse
  let brandSlug: String
  var group: String?

  private var first: CompanyLessonPlace {
    CompanyLessonPlace(brandSlug: brandSlug, courseSlug: course.slug)
  }

  var body: some View {
    Group {
      if course.isSeries {
        PageLink(route: .companyCourse(slug: course.slug, brandSlug: brandSlug)) { row }
      } else {
        Button {
          router.open(.companyLesson(first))
        } label: {
          row.contentShape(.rect)
        }
        .buttonStyle(.plain)
        .task { await store.lesson(at: first).prepare() }
      }
    }
    .listRowSeparator(.hidden)
  }

  private var row: some View {
    AccessibilityStack(spacing: 16, stackedSpacing: 12) {
      LessonCover(cover: course.cover, side: side)

      VStack(alignment: .leading, spacing: 4) {
        Text(withSigns: course.title)
          .typeStyle(.reading.weight(.semibold))
          .foregroundStyle(Color(.foreground))
        FactSegments(facts)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)

      if store.finishedLessons.hasAll(of: course) { FinishedLessonMark() }
    }
    .accessibilityElement(children: .combine)
  }

  private var facts: [String] {
    let pageLanguage = OnboardingAPI.language

    return [
      group,
      course.isSeries ? planLessonCount(course.lessons.count) : nil,
      String(
        localized: "\(course.minutes) min", table: "Voice", locale: .appLanguage,
        comment: "A task's length"),
      course.language == pageLanguage ? nil : Locale.appLanguage.languageTitle(course.language),
    ].compactMap(\.self)
  }
}

struct FinishedLessonMark: View {
  var body: some View {
    StatusMark(status: .done)
      .accessibilityHidden(false)
      .accessibilityElement()
      .accessibilityLabel(
        Text(
          "Finished", tableName: "Brands",
          comment: "Read by screen readers for the check on a lesson finished on this device."))
  }
}
