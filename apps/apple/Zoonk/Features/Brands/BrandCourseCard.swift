import SwiftUI

/// Main's `CoursePicture`: its box is there before the picture is, lit like one on the company's own
/// color, so a course looks finished and nothing moves when the picture comes.
struct BrandCoursePicture: View {
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.imageLoader) private var images

  let imageURL: URL?
  let color: BrandColor?

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)

    shape
      .fill(base)
      .overlay {
        LinearGradient(
          colors: isDark
            ? [.white.opacity(0.08), .black.opacity(0.2)]
            : [.white.opacity(0.4), .black.opacity(0.06)],
          startPoint: .topLeading, endPoint: .bottomTrailing)
      }
      .overlay {
        if let imageURL, let images {
          // The pictures on a company's page are public, so their request carries no session.
          ArtworkImage(loader: images, token: nil, url: imageURL) { phase in
            if case .loaded(let image) = phase {
              image
                .resizable()
                .scaledToFill()
            } else {
              // The loader works only behind something drawn, so nothing at all would never load.
              Color.clear
            }
          }
        }
      }
      .clipShape(shape)
      .accessibilityHidden(true)
  }

  private var isDark: Bool { colorScheme == .dark }

  private var base: Color {
    let own = color.map { Color(.sRGB, red: $0.red, green: $0.green, blue: $0.blue) }
    return Color(.background).mix(with: own ?? .mutedForeground, by: isDark ? 0.38 : 0.14)
  }
}

/// Main's `CourseCard`. `isLead` is a group's one large thing, a card; the others are rows with their
/// picture beside the words, which end in the chevron every row that opens a page does.
struct BrandCourseRow: View {
  @Environment(AppRouter.self) private var router
  @ScaledMetric(relativeTo: .body) private var side = 96.0

  let course: BrandCourse
  let company: Brand
  var isLead = false
  /// Says what the course is about, where its group doesn't.
  var namesProduct = false

  var body: some View {
    let route = AppRoute.brandCourse(slug: course.slug, brandSlug: company.slug)

    Group {
      if isLead {
        Button {
          router.open(route)
        } label: {
          VStack(alignment: .leading, spacing: 16) {
            BrandCoursePicture(imageURL: course.imageURL, color: company.color)
              .aspectRatio(3 / 2, contentMode: .fit)

            words(title: .spokenSentence, line: .reading, spacing: 6)
          }
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      } else {
        PageLink(route: route) {
          AccessibilityStack(spacing: 16, stackedSpacing: 12) {
            BrandCoursePicture(imageURL: course.imageURL, color: company.color)
              .frame(width: side, height: side)

            words(title: .reading.weight(.semibold), line: .body, spacing: 4)
          }
        }
      }
    }
    .listRowSeparator(.hidden)
  }

  private func words(title: TypeStyle, line: TypeStyle, spacing: Double) -> some View {
    VStack(alignment: .leading, spacing: spacing) {
      if namesProduct {
        Text(verbatim: course.productName)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }

      Text(verbatim: course.title)
        .typeStyle(title)
        .foregroundStyle(Color(.foreground))

      Text(verbatim: course.line)
        .typeStyle(line)
        .foregroundStyle(.mutedForeground)
    }
    .fixedSize(horizontal: false, vertical: true)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// A company's courses for each kind of customer, each followed by how to use what they have, then
/// the first courses, as main's `listAcademyParts`.
struct BrandCourseSections: View {
  let profile: BrandProfile

  private var guideCount: Int { profile.shelves.reduce(0) { $0 + $1.guides.count } }

  var body: some View {
    ForEach(profile.shelves) { shelf in
      if !shelf.courses.isEmpty {
        // One kind of customer needs no name: the page is all for them.
        ShelfSection(
          title: profile.shelves.count > 1 ? shelf.title : nil, courses: shelf.courses,
          company: profile.brand)
      }

      ForEach(shelf.guides) { guide in
        GuideSection(guide: guide, company: profile.brand, isOnly: guideCount == 1)
      }
    }

    if !profile.firstCourses.isEmpty {
      Section {
        ForEach(profile.firstCourses) { course in
          BrandCourseRow(course: course, company: profile.brand, namesProduct: true)
        }
      } header: {
        SectionTitle(
          Text(
            "Get started", tableName: "Brands",
            comment:
              "Over the first courses for people who just got one of a company's products, one card for each."
          ), role: .section)
      }
    }
  }
}

private struct ShelfSection: View {
  let title: String?
  let courses: [BrandCourse]
  let company: Brand

  var body: some View {
    Section {
      ForEach(courses) { course in
        BrandCourseRow(course: course, company: company, isLead: course.id == courses.first?.id)
      }
    } header: {
      if let title {
        SectionTitle(Text(verbatim: title), role: .section)
      }
    }
  }
}

/// One of a list in order, its number in a column of its own.
struct NumberedRow: View {
  @ScaledMetric(relativeTo: .body) private var column = 16.0

  let number: Int
  let title: String
  var titleStyle = TypeStyle.rowTitle
  var line: String?

  var body: some View {
    ListRow(
      Text(verbatim: title), titleStyle: titleStyle, description: line.map { Text(verbatim: $0) },
      alignment: .firstTextBaseline
    ) {
      Text(number, format: .number)
        .typeStyle(.data)
        .frame(minWidth: column, alignment: .leading)
    } trailing: {
      EmptyView()
    }
  }
}

/// A product's courses in the order someone needs them, so they're numbered instead of pictured.
private struct GuideSection: View {
  let guide: BrandShelf.Guide
  let company: Brand
  let isOnly: Bool

  var body: some View {
    Section {
      ForEach(Array(guide.courses.enumerated()), id: \.element.id) { index, course in
        PageLink(route: .brandCourse(slug: course.slug, brandSlug: company.slug)) {
          NumberedRow(number: index + 1, title: course.title, line: course.line)
        }
      }
    } header: {
      SectionTitle(title, role: .section)
    }
  }

  /// Where several products have a list, each one's name says enough.
  private var title: Text {
    guard isOnly else { return Text(verbatim: guide.productName) }

    return Text(
      "How to use \(guide.productName)", tableName: "Brands",
      comment:
        "Over the numbered courses that teach one product to someone who has it. The value is its name, like “Halden Pump”."
    )
  }
}
