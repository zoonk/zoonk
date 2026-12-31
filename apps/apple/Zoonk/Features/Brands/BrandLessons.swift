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

  /// Fewer than this read as one list, whichever kind each is.
  private static let howTosWithHeading = 3

  var body: some View {
    let parts = parts

    ForEach(parts) { part in
      let isFirst = part.id == parts.first?.id
      let lead = isFirst ? part.lessons.first : nil
      // The page's own name is over all of it already.
      let isNamed = parts.count > 1 && !(isFirst && part.name == brand.name)
      let howTo = part.lessons.filter { $0.kind == .howTo }
      let isOneList = !isFirst && howTo.count < Self.howTosWithHeading
      let whys = isOneList ? part.lessons : part.lessons.filter { $0.kind == .why }
      let howTos = isOneList ? [] : howTo

      if !whys.isEmpty {
        Section {
          LessonCards(lessons: whys, lead: lead, brandSlug: brand.slug)
        } header: {
          if isNamed { productTitle(part.name) }
        }
      }

      if !howTos.isEmpty {
        Section {
          LessonCards(lessons: howTos, lead: lead, brandSlug: brand.slug)
        } header: {
          if isNamed, whys.isEmpty { productTitle(part.name).padding(.bottom, 8) }
          SectionTitle(
            Text(
              "How to", tableName: "Brands",
              comment:
                "Over the lessons on a company's page that each teach one task with its product, such as “Send an invoice”. The titles under it finish the words."
            ), role: isNamed ? .sectionTitle : .section)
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
}

/// A section's lessons: rows on a phone, and a grid where the page is wide, with the page's first
/// large beside the one after it.
private struct LessonCards: View {
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.isPaneSplit) private var isPaneSplit
  @Environment(\.stacksContent) private var isStacked

  let lessons: [CompanyCourse]
  let lead: CompanyCourse?
  let brandSlug: String

  private var hasLead: Bool { lead != nil && lessons.first?.id == lead?.id }

  var body: some View {
    if sizeClass == .regular, !isPaneSplit, !isStacked {
      VStack(alignment: .leading, spacing: 28) {
        if hasLead {
          LeadColumns(spacing: 20) {
            ForEach(lessons.prefix(2)) { card($0, size: $0.id == lead?.id ? .lead : .tile) }
          }
        }

        let rest = lessons.dropFirst(hasLead ? 2 : 0)
        if !rest.isEmpty {
          LazyVGrid(
            columns: Array(
              repeating: GridItem(.flexible(), spacing: 20, alignment: .top), count: 3),
            alignment: .leading, spacing: 28
          ) {
            ForEach(rest) { card($0, size: .tile) }
          }
        }
      }
      .rowInsets(.top, 4)
      .listRowSeparator(.hidden)
    } else {
      ForEach(lessons) { lesson in
        card(lesson, size: lesson.id == lead?.id ? .lead : .row)
          // A title over it already keeps its room.
          .rowInsets(.top, lesson.id == lessons.first?.id ? 4 : rowPadding)
      }
    }
  }

  private func card(_ lesson: CompanyCourse, size: CompanyLessonCard.Size) -> some View {
    CompanyLessonCard(course: lesson, brandSlug: brandSlug, size: size)
  }
}

/// The first takes three fifths of the width, alone too, so a picture never fills the screen.
private struct LeadColumns: Layout {
  let spacing: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let width = proposal.width ?? 0
    let heights = zip(subviews, widths(in: width)).map {
      $0.sizeThatFits(ProposedViewSize(width: $1, height: nil)).height
    }
    return CGSize(width: width, height: heights.max() ?? 0)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    var x = bounds.minX
    for (subview, width) in zip(subviews, widths(in: bounds.width)) {
      subview.place(
        at: CGPoint(x: x, y: bounds.minY), proposal: ProposedViewSize(width: width, height: nil))
      x += width + spacing
    }
  }

  private func widths(in width: CGFloat) -> [CGFloat] {
    let room = width - spacing
    return [room * 0.6, room * 0.4]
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
