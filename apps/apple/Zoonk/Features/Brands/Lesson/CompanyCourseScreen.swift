import SwiftUI

/// What a course's address on a company's page opens. A lesson alone has nothing to list, so it plays
/// over the company's page; one that left the page shows what the company has instead, since its
/// address may be on a printed poster.
struct CompanyCourseScreen: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store

  let slug: String
  let brandSlug: String

  var body: some View {
    let reads = store.reads(ofCourse: slug, brandSlug: brandSlug)
    let opening = store.opening(ofCourse: slug, brandSlug: brandSlug)

    Group {
      switch opening {
      case .course(let course):
        CompanyCoursePage(course: course, brandSlug: brandSlug)
      case .failed:
        BrandPageFailure {
          for read in reads { await read.refresh() }
        }
      case .gone, .lesson, .loading:
        PageLoading()
      }
    }
    .barTitleAfterHero(title(opening))
    .onChange(of: opening, initial: true) { _, opening in
      guard opening == .gone || opening == .lesson else { return }
      router.open(.brand(slug: brandSlug))
      if opening == .lesson {
        router.open(.companyLesson(CompanyLessonPlace(brandSlug: brandSlug, courseSlug: slug)))
      }
    }
    .loads(reads)
  }

  private func title(_ opening: CompanyCourseOpening) -> String {
    if case .course(let course) = opening { course.title } else { "" }
  }
}

/// Main's `CourseScreen`: what a course leads to, everything in it at once, and one button that starts
/// it or goes on.
private struct CompanyCoursePage: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store

  let course: CompanyCourse
  let brandSlug: String

  var body: some View {
    let progress = store.finishedLessons.progress(in: course)
    let opens = (progress.isStarted ? progress.next : nil) ?? course.lessons.first

    ProfileColumns {
      Section {
        VStack(alignment: .leading, spacing: 16) {
          HeroTitle(course.title)
          if let line = course.line {
            Text(verbatim: line)
              .typeStyle(.reading)
              .foregroundStyle(Color(.foreground))
              .fixedSize(horizontal: false, vertical: true)
          }
          VStack(alignment: .leading, spacing: 6) {
            if let needs = course.needs {
              Text(verbatim: needs)
                .typeStyle(.reading)
                .foregroundStyle(Color(.foreground))
                .fixedSize(horizontal: false, vertical: true)
            }
            CourseFacts(course: course)
          }
          if progress.isStarted { CourseMeter(progress: progress) }
          if let opening = course.opening { picture(opening).padding(.top, 4) }
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }
    } details: {
      ForEach(course.chapters) { chapter in
        Section {
          CompanyLessonLines(
            course: course, lessons: chapter.lessons,
            nextID: progress.isStarted ? progress.next?.id : nil
          ) { router.open(.companyLesson(place(of: $0))) }
        } header: {
          if course.chapters.count > 1 {
            SectionTitle(Text(verbatim: chapter.title), role: .section)
          }
        }
      }
    }
    .bottomBar {
      if let opens {
        Button {
          router.open(.companyLesson(place(of: opens)))
        } label: {
          label(progress)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .barMainAction()
      }
    }
    .playsVideos(
      about: course.title,
      from: store.known(slug: brandSlug)?.videoSite ?? .zoonkSite
    )
    .task(id: opens?.id) { if let opens { await store.lesson(at: place(of: opens)).prepare() } }
  }

  /// What people make in it, or who teaches it.
  private func picture(_ opening: CompanyCourse.Opening) -> some View {
    let picture = ProductPicture(
      image: LessonStepImage(
        id: opening.picture.url.absoluteString, url: opening.picture.url.absoluteString,
        width: opening.picture.size.map { Int($0.width) },
        height: opening.picture.size.map { Int($0.height) }),
      frame: opening.picture.frame, video: opening.video, isOpening: true, pressRing: nil)

    return picture.pictureFrame(
      aspectRatio: picture.aspectRatio, maxHeight: sizeClass == .regular ? 304 : 256,
      alignment: .leading)
  }

  private func place(of lesson: CompanyCourse.Lesson) -> CompanyLessonPlace {
    CompanyLessonPlace(brandSlug: brandSlug, courseSlug: course.slug, lessonSlug: lesson.slug)
  }

  private func label(_ progress: CompanyCourseProgress) -> Text {
    if !progress.isStarted {
      Text(
        "Start", tableName: "Brands",
        comment: "[start-button] Opens the first lesson of a company's course.")
    } else if progress.next == nil {
      Text(
        "Start again", tableName: "Brands",
        comment: "The button of a course someone finished, which plays it from its first lesson.")
    } else {
      Text("Continue", tableName: "Brands")
    }
  }
}

/// Main's `CourseLessons`: lessons of a course by their place in it, a check on each finished one and
/// the one to go on with in bold.
struct CompanyLessonLines: View {
  @Environment(BrandsStore.self) private var store

  let course: CompanyCourse
  let lessons: [CompanyCourse.Lesson]
  let nextID: String?
  let open: (CompanyCourse.Lesson) -> Void

  var body: some View {
    let numbers = Dictionary(
      course.lessons.enumerated().map { ($1.id, $0 + 1) }, uniquingKeysWith: { first, _ in first })

    ForEach(lessons) { lesson in
      CompanyLessonLine(
        title: lesson.title, number: numbers[lesson.id] ?? 0,
        isFinished: store.finishedLessons.contains(lesson.id), isNext: lesson.id == nextID
      ) { open(lesson) }
    }
  }
}

private struct CompanyLessonLine: View {
  @ScaledMetric(relativeTo: .subheadline) private var column = 24.0

  let title: String
  let number: Int
  let isFinished: Bool
  let isNext: Bool
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      HStack(alignment: .firstTextBaseline, spacing: 16) {
        Group {
          if isFinished {
            FinishedLessonMark()
          } else {
            Text(number, format: .number)
              .typeStyle(.body.monospaced())
              .foregroundStyle(.mutedForeground)
          }
        }
        .frame(minWidth: column, alignment: .trailing)

        Text(withSigns: title)
          .typeStyle(isNext ? .reading.weight(.semibold) : .reading)
          .foregroundStyle(Color(.foreground))
          .multilineTextAlignment(.leading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      .accessibilityElement(children: .combine)
      .accessibilityAddTraits(isNext ? .isSelected : [])
      .padding(.vertical, 10)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .rowInsets(.all, 0)
    .listRowSeparator(.hidden)
  }
}
