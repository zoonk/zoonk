import SwiftUI

/// A followed brand with its newest thing. Opening it takes its dot away. What teaches it opens
/// only while it's new, so the brand's page, where someone unfollows, stays in reach.
struct FollowedBrandRow: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store

  let followed: FollowedBrand
  var inDirectory = false

  var body: some View {
    Button {
      if followed.isNew {
        store.openNews(followed.id)
      }

      if followed.isNew, let news = followed.news, let courseID = news.courseID {
        router.open(.course(courseId: courseID, title: news.title))
      } else if followed.isNew, let slug = followed.news?.openingSlug {
        router.open(.job(slug: slug, brandSlug: followed.brand.slug))
      } else if followed.isNew, let slug = followed.news?.lessonSlug {
        router.open(
          link: .route(
            .companyLesson(
              CompanyLessonPlace(brandSlug: followed.brand.slug, courseSlug: slug))))
      } else if let product = followed.product, !followed.isNew {
        router.open(.product(slug: product.slug, brandSlug: followed.brand.slug))
      } else {
        router.open(.brand(slug: followed.brand.slug))
      }
    } label: {
      DirectoryCard(
        brand: followed.brand, product: followed.product, news: followed.news,
        isNew: followed.isNew, inDirectory: inDirectory
      )
      .disclosureChevron()
    }
    .tint(.primary)
    .rowInsets(.all, 8)
    .listRowSeparator(inDirectory ? .hidden : .automatic)
  }
}

struct DirectoryCard: View {
  let brand: Brand
  var product: ProductSummary?
  var news: FollowedBrand.News?
  var isNew = false
  var inDirectory = true
  var markSize: Double = 48
  /// Left out where no product of a list has a picture, since a letter for each says nothing.
  var hasMark = true

  private var line: Text? {
    if let news {
      if news.openingSlug != nil {
        return Text(
          "New job: \(news.title)", tableName: "Brands",
          comment: "Under a followed company or product. The value is the job title.")
      }
      return Text(verbatim: news.title)
    }
    return (product == nil ? brand.line : product?.line).map { Text(verbatim: $0) }
  }

  var body: some View {
    AccessibilityStack(spacing: 16) {
      if let product {
        if hasMark { CompanyMark(product, size: markSize) }
      } else {
        CompanyMark(brand, size: inDirectory ? markSize : 40)
      }
      VStack(alignment: .leading, spacing: 4) {
        HStack(spacing: 6) {
          Text(verbatim: product?.name ?? brand.name).typeStyle(.reading.weight(.semibold))
            .foregroundStyle(Color(.foreground))
          if inDirectory, product == nil, brand.isVerified { VerifiedMark() }
          if isNew { NewMark() }
        }
        if let line { line.typeStyle(.meta).foregroundStyle(.mutedForeground) }
      }.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }.accessibilityElement(children: .combine)
  }
}

struct VerifiedMark: View {
  static let symbol = Image(systemName: "checkmark.seal.fill")
  static let label = Text(
    "Verified", tableName: "Brands",
    comment: "The check beside a company or a person whose page is verified.")

  var body: some View {
    Self.symbol.foregroundStyle(.success).accessibilityLabel(Self.label)
  }
}

/// Something from a brand the person hasn't opened yet.
struct NewMark: View {
  @ScaledMetric(relativeTo: .body) private var size = 8.0

  var body: some View {
    Circle()
      .fill(.success)
      .frame(width: size, height: size)
      .accessibilityElement()
      .accessibilityLabel(
        Text(
          "New", tableName: "Brands",
          comment:
            "Read by screen readers for the dot beside a brand with something the person hasn't opened yet."
        ))
  }
}
