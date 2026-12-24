import SwiftUI

/// Main's page of one of a company's courses: what it solves and the lessons it promises. A course
/// that left the company's page shows what the company has instead, since its address may be on a
/// printed poster.
struct BrandCourseScreen: View {
  @Environment(BrandsStore.self) private var store
  @State private var start = CompanyPlanStart()

  let slug: String
  let brandSlug: String

  var body: some View {
    let profile = store.profile(slug: brandSlug)

    if let loaded = profile.value, let course = loaded.ownCourses.first(where: { $0.slug == slug })
    {
      BrandCoursePage(course: course, company: loaded.brand, start: start)
        .loads(profile)
        .companyPlanStart(start, .course(course.id), at: loaded.brand)
        .onChange(of: start.stop) { _, stop in
          if stop == .gone { Task { await profile.refresh() } }
        }
        .barTitleAfterHero(course.title)
        .visitorLogIn()
    } else {
      BrandScreen(slug: brandSlug)
    }
  }
}

private struct BrandCoursePage: View {
  let course: BrandCourse
  let company: Brand
  let start: CompanyPlanStart

  var body: some View {
    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 24) {
          CompanyLine(company: company)

          if course.imageURL != nil {
            BrandCoursePicture(imageURL: course.imageURL, color: company.color)
              .aspectRatio(3 / 2, contentMode: .fit)
          }

          VStack(alignment: .leading, spacing: 12) {
            HeroTitle(course.title)

            Text(verbatim: course.line)
              .typeStyle(.lead)
              .foregroundStyle(.mutedForeground)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      Section {
        ForEach(Array(course.lessons.enumerated()), id: \.offset) { index, lesson in
          NumberedRow(number: index + 1, title: lesson, titleStyle: .reading)
        }
      }
    }
    .lonePage()
    .bottomBar(note: start.courseNote) {
      CompanyPlanButton(
        start: start, plan: .course(course.id), company: company,
        title: Text(
          "Start", tableName: "Brands", comment: "[start-button] Starts a course from its page."))
    }
  }
}
