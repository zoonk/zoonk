import SwiftUI

/// What a course's address on a company's page opens: a few lessons that go in order, each a press
/// away. A lesson alone has nothing to list, so it plays over the company's page; one that left the
/// page shows what the company has instead, since its address may be on a printed poster.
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
      case .series(let course):
        CompanySeries(course: course, brandSlug: brandSlug)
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
    if case .series(let course) = opening { course.title } else { "" }
  }
}

private struct CompanySeries: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  @ScaledMetric(relativeTo: .largeTitle) private var photoSide = 56.0
  @ScaledMetric(relativeTo: .largeTitle) private var iconSide = 32.0

  let course: CompanyCourse
  let brandSlug: String

  var body: some View {
    ZoonkList {
      Section {
        AccessibilityStack(spacing: 16, stackedSpacing: 12) {
          LessonCover(cover: course.cover, photoSide: photoSide, iconSide: iconSide)
          HeroTitle(course.title)
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      Section {
        ForEach(Array(course.lessons.enumerated()), id: \.element.id) { index, lesson in
          let place = CompanyLessonPlace(
            brandSlug: brandSlug, courseSlug: course.slug, place: index + 1)

          Button {
            router.open(.companyLesson(place))
          } label: {
            HStack(spacing: 12) {
              NumberedRow(number: index + 1, title: lesson.title, titleStyle: .reading)
                .frame(maxWidth: .infinity, alignment: .leading)
              if store.finishedLessons.contains(lesson.id) { FinishedLessonMark() }
            }
            .disclosureChevron()
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .task { if index == 0 { await store.lesson(at: place).prepare() } }
        }
      }
    }
    .lonePage()
  }
}
