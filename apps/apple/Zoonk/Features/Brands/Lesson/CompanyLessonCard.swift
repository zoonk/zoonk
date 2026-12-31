import SwiftUI

/// A lesson on a company's page: a press plays it, or lists the few that go in order.
struct CompanyLessonCard: View {
  enum Size {
    /// The page's first: its product large, the one thing someone sees before reading.
    case lead
    case row
    /// In a grid, on a screen with room for one.
    case tile
  }

  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @ScaledMetric(relativeTo: .body) private var width = 112.0

  let course: CompanyCourse
  let brandSlug: String
  var size = Size.row
  /// Its product, where the list around it doesn't say.
  var group: String?

  private var first: CompanyLessonPlace {
    CompanyLessonPlace(brandSlug: brandSlug, courseSlug: course.slug)
  }

  private var series: AppRoute { .companyCourse(slug: course.slug, brandSlug: brandSlug) }

  var body: some View {
    Group {
      if course.isSeries, size == .row {
        PageLink(route: series) { card }
      } else {
        Button {
          router.open(course.isSeries ? series : .companyLesson(first))
        } label: {
          card.contentShape(.rect)
        }
        .buttonStyle(.plain)
        // Its lesson is there before the press.
        .task { await store.lesson(at: first).prepare() }
      }
    }
    .listRowSeparator(.hidden)
  }

  @ViewBuilder private var card: some View {
    switch size {
    case .lead, .tile:
      VStack(alignment: .leading, spacing: size == .lead ? 12 : 8) {
        if let cover = course.cover { LessonCover(cover: cover) }
        words(size == .lead ? .section : .reading.weight(.semibold))
      }
    case .row:
      AccessibilityStack(spacing: 16, stackedSpacing: 12) {
        if let cover = course.cover {
          LessonCover(cover: cover).frame(width: width)
        }
        words(.reading.weight(.semibold))
      }
    }
  }

  private func words(_ title: TypeStyle) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 12) {
      VStack(alignment: .leading, spacing: 4) {
        Text(withSigns: course.title)
          .typeStyle(title)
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
