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
  /// One inside the course, which its row names.
  var lesson: CompanyCourse.Lesson?
  var group: String?
  /// What it says that a search was for, when its title doesn't.
  var line: String?

  private var opensCourse: Bool { lesson == nil && course.isCourse }

  private var place: CompanyLessonPlace {
    CompanyLessonPlace(brandSlug: brandSlug, courseSlug: course.slug, lessonSlug: lesson?.slug)
  }

  var body: some View {
    Button {
      router.open(
        opensCourse
          ? .companyCourse(slug: course.slug, brandSlug: brandSlug) : .companyLesson(place))
    } label: {
      row.contentShape(.rect)
    }
    .buttonStyle(.plain)
    .task { if !opensCourse { await store.lesson(at: place).prepare() } }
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
      Text(withSigns: lesson?.title ?? course.title)
        .typeStyle(.reading.weight(.medium))
        .foregroundStyle(Color(.foreground))
      if let line {
        Text(verbatim: line)
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
          .lineLimit(2)
      }
      if !facts.isEmpty {
        FactSegments(facts)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)

    if isFinished {
      FinishedLessonMark().frame(height: lineHeight)
    }
  }

  private var isFinished: Bool {
    if let lesson {
      store.finishedLessons.contains(lesson.id)
    } else {
      store.finishedLessons.progress(in: course).next == nil
    }
  }

  private var facts: [String] {
    let pageLanguage = OnboardingAPI.language

    return [
      group,
      lesson == nil ? nil : course.title,
      opensCourse ? planLessonCount(course.lessons.count) : nil,
      course.language == pageLanguage ? nil : Locale.appLanguage.languageTitle(course.language),
    ].compactMap(\.self)
  }
}

/// Main's `CompanyCourseRow`: a course is a bigger thing than a lesson, so its row says what someone
/// has by the end of it.
struct CompanyCourseRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @ScaledMetric(relativeTo: .body) private var iconSide = 24.0
  @ScaledMetric(relativeTo: .caption) private var meterWidth = 112.0

  let course: CompanyCourse
  let brandSlug: String

  var body: some View {
    let progress = store.finishedLessons.progress(in: course)

    Button {
      router.open(.companyCourse(slug: course.slug, brandSlug: brandSlug))
    } label: {
      HStack(alignment: .top, spacing: 14) {
        LessonCover(cover: course.cover, photoSide: iconSide, iconSide: iconSide)

        VStack(alignment: .leading, spacing: 6) {
          Text(withSigns: course.title)
            .typeStyle(.courseTitle)
            .foregroundStyle(Color(.foreground))
          if let line = course.line {
            Text(verbatim: line)
              .typeStyle(.reading)
              .foregroundStyle(.mutedForeground)
          }
          FlowLayout(spacing: 12, rowSpacing: 4) {
            if let need = course.shortNeed {
              Text(verbatim: need)
                .typeStyle(.body)
                .foregroundStyle(Color(.foreground))
            }
            CourseFacts(course: course)
            if progress.next == nil {
              FinishedLessonMark()
            } else if progress.isStarted {
              CourseMeter(progress: progress).frame(width: meterWidth)
            }
          }
        }
        .multilineTextAlignment(.leading)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .accessibilityElement(children: .combine)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .rowInsets(.all, 16)
    .listRowSeparator(.hidden)
  }
}

/// Main's `useCourseFacts`: how much there is to a course.
struct CourseFacts: View {
  let course: CompanyCourse

  var body: some View {
    FactSegments([
      planLessonCount(course.lessons.count), studyDuration(minutes: course.minutes),
    ])
    .typeStyle(.data)
    .foregroundStyle(.mutedForeground)
  }
}

/// A course's chapters, each filled as far as someone is in it.
struct CourseMeter: View {
  let progress: CompanyCourseProgress

  var body: some View {
    MeterParts(parts: progress.shares.map { .init(fill: .share($0)) })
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
