import SwiftUI

/// Everything a brand's page or a product's teaches, in the page's own order: each product's lessons,
/// why it's worth it before how to use it, then Zoonk's own courses.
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
      let lead = part.id == parts.first?.id ? part.lessons.first : nil
      let whys = part.lessons.filter { $0.kind == .why }
      let howTos = part.lessons.filter { $0.kind == .howTo }

      if !whys.isEmpty {
        Section {
          ForEach(whys) { card($0, isLead: $0.id == lead?.id, opens: $0.id == whys.first?.id) }
        } header: {
          if parts.count > 1 { productTitle(part.name) }
        }
      }

      if !howTos.isEmpty {
        Section {
          ForEach(howTos) { card($0, isLead: $0.id == lead?.id, opens: $0.id == howTos.first?.id) }
        } header: {
          if parts.count > 1, whys.isEmpty { productTitle(part.name).padding(.bottom, 8) }
          SectionTitle(
            Text(
              "How to", tableName: "Brands",
              comment:
                "Over the lessons on a company's page that each teach one task with its product, such as “Send an invoice”. The titles under it finish the words."
            ), role: parts.count > 1 ? .sectionTitle : .section)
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

  private func productTitle(_ name: String) -> some View {
    SectionTitle(Text(verbatim: name), role: .section)
  }

  /// `opens` its section, right under a title whose own gap is all the room it needs.
  private func card(_ lesson: CompanyCourse, isLead: Bool, opens: Bool) -> some View {
    CompanyLessonCard(course: lesson, brandSlug: brand.slug, size: isLead ? .lead : .row)
      .rowInsets(.top, opens ? 4 : rowPadding)
  }
}

/// What's about the words someone typed, or on the topic they opened.
struct FoundLessons: View {
  let lessons: [BrandLesson]
  let brand: Brand

  var body: some View {
    let hasSeveralProducts = Set(lessons.map(\.productID)).count > 1

    Section {
      ForEach(lessons) { lesson in
        switch lesson {
        case .company(let course):
          CompanyLessonCard(
            course: course, brandSlug: brand.slug,
            group: hasSeveralProducts ? course.productName : nil)
        case .zoonk(let course):
          BrandCourseRow(course: course, company: brand)
        }
      }
    }
  }
}

/// What a company makes, by its real pictures. One without a picture shows its name alone.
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
                  LessonCover(cover: .init(url: url, size: nil, frame: .whole))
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
