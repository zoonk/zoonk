import SwiftUI

struct BrandLessonList: View {
  let finder: BrandFinder
  let brand: Brand

  private struct Part: Identifiable {
    let id: String
    let name: String
    var lessons: [CompanyCourse]
  }

  private var parts: [Part] {
    finder.lessons.reduce(into: []) { parts, lesson in
      if parts.last?.id == lesson.productID {
        parts[parts.count - 1].lessons.append(lesson)
      } else {
        parts.append(Part(id: lesson.productID, name: lesson.productName, lessons: [lesson]))
      }
    }
  }

  var body: some View {
    let parts = parts

    ForEach(parts) { part in
      let alone = part.lessons.filter { !$0.isCourse }
      let hasPhotos = alone.contains(where: \.hasPhoto)

      let courses = part.lessons.filter(\.isCourse)
      let rows = ForEach(alone) {
        CompanyLessonRow(course: $0, brandSlug: brand.slug, hasPhotos: hasPhotos)
      }

      Section {
        ForEach(courses) { CompanyCourseRow(course: $0, brandSlug: brand.slug) }
        if courses.isEmpty { rows }
      } header: {
        // The page's own name is over all of it already.
        if parts.count > 1, part.id != parts.first?.id || part.name != brand.name {
          SectionTitle(Text(verbatim: part.name), role: .section)
        }
      }

      if !courses.isEmpty, !alone.isEmpty {
        Section {
          rows
        } header: {
          SectionTitle(
            Text(
              "Quick lessons", tableName: "Brands",
              comment:
                "On a company's page, over its lessons that are in no course, under its courses. Each takes a minute or two."
            ), role: .section)
        }
      }
    }

    if !finder.courses.isEmpty {
      Section {
        ForEach(finder.courses) { BrandCourseRow(course: $0, company: brand) }
      } header: {
        if !finder.lessons.isEmpty {
          SectionTitle(
            Text(
              "Courses by Zoonk", tableName: "Brands",
              comment:
                "On a company's page, over the courses Zoonk made about its products. “Zoonk” is our name."
            ), role: .section)
        }
      }
    }
  }
}

struct FoundLessons: View {
  let lessons: [FoundLesson]
  let brand: Brand

  var body: some View {
    let hasSeveralProducts = Set(lessons.map(\.lesson.productID)).count > 1
    let hasPhotos = lessons.contains(where: \.lesson.hasPhoto)

    Section {
      ForEach(lessons) { found in
        switch found.lesson {
        case .company(let course):
          CompanyLessonRow(
            course: course, brandSlug: brand.slug, hasPhotos: hasPhotos,
            group: hasSeveralProducts ? course.productName : nil, line: found.line)
        case .lesson(let lesson, let course):
          CompanyLessonRow(
            course: course, brandSlug: brand.slug, hasPhotos: hasPhotos, lesson: lesson,
            group: hasSeveralProducts ? course.productName : nil, line: found.line)
        case .zoonk(let course):
          BrandCourseRow(course: course, company: brand)
        }
      }
    }
  }
}

struct ProductPictures: View {
  @Environment(\.stacksContent) private var isStacked
  @Environment(AppRouter.self) private var router

  let products: [ProductSummary]
  let brandSlug: String

  var body: some View {
    let pictured = products.filter { $0.imageURL != nil }

    Section {
      if !pictured.isEmpty {
        LazyVGrid(
          columns: Array(
            repeating: GridItem(.flexible(), spacing: 12, alignment: .top),
            count: isStacked ? 1 : 2),
          alignment: .leading, spacing: 24
        ) {
          ForEach(pictured) { product in
            Button {
              open(product)
            } label: {
              VStack(alignment: .leading, spacing: 8) {
                if let url = product.imageURL {
                  BrandCoursePicture(imageURL: url, color: nil)
                    .aspectRatio(1.5, contentMode: .fit)
                }
                name(of: product)
              }
              .contentShape(.rect)
            }
            .buttonStyle(.plain)
          }
        }
        .listRowSeparator(.hidden)
        .listBlock()
      }

      ForEach(products.filter { $0.imageURL == nil }) { product in
        PageLink(route: .product(slug: product.slug, brandSlug: brandSlug)) { name(of: product) }
          .listRowSeparator(.hidden)
      }
    }
  }

  private func open(_ product: ProductSummary) {
    router.open(.product(slug: product.slug, brandSlug: brandSlug))
  }

  private func name(of product: ProductSummary) -> some View {
    Text(verbatim: product.name)
      .typeStyle(.reading.weight(.semibold))
      .foregroundStyle(Color(.foreground))
      .multilineTextAlignment(.leading)
      .fixedSize(horizontal: false, vertical: true)
  }
}

struct NoLessons: View {
  var body: some View {
    ProfileEmpty(
      icon: "book",
      title: Text(
        "No lessons yet", tableName: "Brands",
        comment: "On the page of a company or a product nobody has made a lesson about yet."))
  }
}
