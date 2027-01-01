import SwiftUI

/// Main's `LessonRow`: people look for its title, so that leads. In a list with a photo, every row
/// has a photo's room, so the titles start on one edge.
struct CompanyLessonRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @ScaledMetric(relativeTo: .body) private var photoSide = 48.0
  /// As tall as a line of the title, so an icon stands level with the first one.
  @ScaledMetric(relativeTo: .callout) private var lineHeight = 24.0

  let course: CompanyCourse
  let brandSlug: String
  let hasPhotos: Bool
  var group: String?

  private var first: CompanyLessonPlace {
    CompanyLessonPlace(brandSlug: brandSlug, courseSlug: course.slug)
  }

  var body: some View {
    Button {
      router.open(
        course.isSeries
          ? .companyCourse(slug: course.slug, brandSlug: brandSlug) : .companyLesson(first))
    } label: {
      row.contentShape(.rect)
    }
    .buttonStyle(.plain)
    .task { if !course.isSeries { await store.lesson(at: first).prepare() } }
    .listRowSeparator(.hidden)
  }

  private var row: some View {
    Group {
      if hasPhotos {
        AccessibilityStack(spacing: 16, stackedSpacing: 12) { cells }
      } else {
        HStack(alignment: .top, spacing: 14) { cells }
      }
    }
    .accessibilityElement(children: .combine)
  }

  @ViewBuilder private var cells: some View {
    LessonCover(
      cover: course.cover, photoSide: photoSide, iconSide: lineHeight, isAmongPhotos: hasPhotos)

    VStack(alignment: .leading, spacing: 4) {
      Text(withSigns: course.title)
        .typeStyle(.reading.weight(.medium))
        .foregroundStyle(Color(.foreground))
      if !facts.isEmpty {
        FactSegments(facts)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)

    if store.finishedLessons.hasAll(of: course) {
      FinishedLessonMark().frame(height: lineHeight)
    }
  }

  private var facts: [String] {
    let pageLanguage = OnboardingAPI.language

    return [
      group,
      course.isSeries ? planLessonCount(course.lessons.count) : nil,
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
