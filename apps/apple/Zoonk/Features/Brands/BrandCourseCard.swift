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

/// One of Zoonk's own courses about a product, which opens in the catalog.
struct BrandCourseRow: View {
  @ScaledMetric(relativeTo: .body) private var width = 112.0
  let course: BrandCourse
  let company: Brand

  var body: some View {
    PageLink(route: .course(courseId: course.id, title: course.title)) {
      AccessibilityStack(spacing: 16, stackedSpacing: 12) {
        BrandCoursePicture(imageURL: course.imageURL, color: company.color)
          .frame(width: width, height: width / LessonCover.aspectRatio)
        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: course.title)
            .typeStyle(.reading.weight(.semibold))
            .foregroundStyle(Color(.foreground))
          if let count = course.lessonCount {
            Text(verbatim: planLessonCount(count))
              .typeStyle(.meta)
              .foregroundStyle(.mutedForeground)
          }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .listRowSeparator(.hidden)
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
