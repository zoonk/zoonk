import SwiftUI

enum PersonTab: String, CaseIterable {
  case experience, projects, skills, interests

  var title: Text {
    switch self {
    case .experience:
      Text("Experience", tableName: "People", comment: "Jobs and schools on a page.")
    case .projects: Text("Projects", tableName: "People", comment: "Things someone has made.")
    case .skills: Text("Skills", tableName: "People", comment: "What someone can do.")
    case .interests: Text("Interests", tableName: "People", comment: "Things someone likes.")
    }
  }
}

enum PageStep: String, Decodable { case line, photo, work, publish }

enum PageForm: Hashable, Identifiable {
  case details, photo, publish, cv
  case job(String?)
  case school(String?)
  case skill(String?)
  case project(String?)
  case interest(String?)
  case order(PersonTab)
  var id: Self { self }
}

extension PeopleSchema.ProfileBrand {
  var mark: Brand {
    Brand(
      id: slug, slug: slug, name: name, kind: .company, logoURL: logo.flatMap(URL.init(string:)),
      color: color.flatMap(BrandColor.init(hex:)))
  }
}

struct PersonHeader: View {
  let name: String
  let verified: Bool
  let photo: String?
  let headline: PeopleSchema.ProfileHeadline?
  let line: String?
  let place: String?
  let belt: PeopleSchema.ProfileBelt?
  let links: [String]
  /// Their own address, where the way to reach them is.
  var site: PeopleSchema.PageAddress?
  var own: OwnPage?
  var edit: ((PageForm) -> Void)?
  @Environment(AppRouter.self) private var router
  @ScaledMetric(relativeTo: .body) private var widePhoto = ProfileTopMetrics.photo

  var body: some View {
    ProfileTop(phoneSpacing: 8) { isWide in
      if let edit {
        Button {
          edit(.photo)
        } label: {
          avatar(isWide)
        }.buttonStyle(.plain)
          .accessibilityLabel(
            Text("Your photo", tableName: "People", comment: "Opens the photo editor."))
      } else {
        avatar(isWide).accessibilityHidden(true)
      }
    } title: {
      HeroTitle(
        own?.hasName == false ? String(localized: "Your page", table: "People") : name,
        verified: verified)
    } words: {
      VStack(alignment: .leading, spacing: 4) {
        if let headline { PersonHeadline(value: headline) }
        if let line {
          Text(verbatim: line).foregroundStyle(.mutedForeground)
        } else if let edit {
          Button {
            edit(.details)
          } label: {
            Text(
              "Add a line about you", tableName: "People", comment: "Write a short introduction."
            )
            .foregroundStyle(.mutedForeground)
          }.buttonStyle(.plain)
        }
      }.typeStyle(.reading)
      ProfileFacts {
        if let own, own.state != ._public {
          ProfileFact(icon: Image(systemName: "lock")) {
            Text("Only you see this", tableName: "People", comment: "The page is private.")
          }
        }
        if let place { Text(verbatim: place) }
        if let belt, let color = ProgressBelt(rawValue: belt.color.rawValue) {
          HStack(spacing: 6) {
            Belt(belt: color).frame(width: 20, height: 16)
            Text(verbatim: "\(String(localized: color.shortTitle)) \(belt.level)")
          }.accessibilityElement(children: .combine)
        }
        if let site, let url = URL(string: site.url) {
          ProfileWebsite(url: url, label: site.label)
        }
        SocialLinks(
          links: links.filter { $0.webAddress != site?.url.webAddress }
            .compactMap(URL.init(string:)))
        if let addresses = own?.addresses {
          ProfileFact(icon: Image(.zoonkMark)) { Text(verbatim: addresses.page.label) }
          Button {
            router.open(.ownDomain)
          } label: {
            ProfileFact(icon: Image(systemName: "globe")) {
              FlowLayout(spacing: 8, rowSpacing: 4) {
                if let site = addresses.site?.value1 {
                  Text(verbatim: site.label)
                } else {
                  Text(
                    "Get your own address", tableName: "People",
                    comment: "Set up a personal site address.")
                }
                if addresses.siteState == .needsPlus {
                  Text(
                    "With a subscription", tableName: "People",
                    comment: "The second address requires a subscription."
                  ).typeStyle(.meta)
                }
              }
            }.contentShape(NearestHitArea())
          }
        }
      }
    }.profileHeader().listRowSeparator(.hidden)
  }

  private func avatar(_ isWide: Bool) -> some View {
    AccountAvatar(name: name, image: photo, size: isWide ? widePhoto : 52)
  }
}

struct PersonHeadline: View {
  @Environment(AppRouter.self) private var router
  let value: PeopleSchema.ProfileHeadline
  var hasLink = true
  var body: some View {
    Text(
      "\(value.title) at \(place)", tableName: "People",
      comment: "[job-at-company] Current job title and company or school."
    )
    .tint(Color(.foreground))
    .environment(
      \.openURL,
      OpenURLAction { _ in
        guard let brand = value.brand?.value1 else { return .discarded }
        router.open(.brand(slug: brand.slug))
        return .handled
      })
  }

  private var place: AttributedString {
    var place = AttributedString(value.placeName)
    if hasLink, let brand = value.brand?.value1 {
      place.link = URL(string: "https://zoonk.com")?.appending(path: "b/\(brand.slug)")
      place.underlineStyle = .softLink
    }
    return place
  }
}

/// A job or a course, one's own and somebody else's alike.
protocol ExperienceRole {
  var id: String { get }
  var title: String { get }
  var line: String? { get }
  var isCurrent: Bool { get }
  var isConfirmed: Bool { get }
  var projects: [PeopleSchema.ProjectPicture] { get }
  var startYear: Int? { get }
  var endYear: Int? { get }
  /// Whether others see it. Only one's own says.
  var isSeen: Bool? { get }
}

protocol ExperiencePlace {
  associatedtype Role: ExperienceRole
  var name: String { get }
  var roles: [Role] { get }
  /// The company, where it has a page to open.
  var linked: PeopleSchema.ProfileBrand? { get }
}

extension PeopleSchema.OwnRole: ExperienceRole {
  var startYear: Int? { started?.value1.year }
  var endYear: Int? { ended?.value1.year }
  var isSeen: Bool? { isShown }
}

extension PeopleSchema.ProfileRole: ExperienceRole {
  var startYear: Int? { started?.value1.year }
  var endYear: Int? { ended?.value1.year }
  var isSeen: Bool? { nil }
}

extension PeopleSchema.OwnPlace: ExperiencePlace {
  var linked: PeopleSchema.ProfileBrand? { brand?.value1 }
}

extension PeopleSchema.ProfilePlace: ExperiencePlace {
  var linked: PeopleSchema.ProfileBrand? { brand?.value1 }
}

/// Where someone worked or studied, each place's name once over every job they had there.
struct PersonPlaces<Place: ExperiencePlace>: View {
  let places: [Place]
  /// Opens a picture of the work by its ID, or the job itself on one's own page.
  let open: (_ place: Place, _ role: Place.Role, _ picture: String?) -> Void

  var body: some View {
    ForEach(places, id: \.roles.first?.id) { place in
      ForEach(place.roles, id: \.id) { role in
        PersonRole(role, at: place, opensList: role.id == places.first?.roles.first?.id) {
          open(place, role, $0)
        }
      }
    }
  }
}

/// One job or course, the first of them there under the place's name. One's own opens as a whole to
/// change it; on somebody else's page the place opens its own.
struct PersonRole: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @ScaledMetric(relativeTo: .callout) private var titleMark = 14.0

  init<Place: ExperiencePlace>(
    _ role: Place.Role, at place: Place, opensList: Bool, open: @escaping (String?) -> Void
  ) {
    self.opensList = opensList
    title = role.title
    line = role.line
    self.place = place.name
    brand = place.linked
    start = role.startYear
    end = role.endYear
    isFirst = role.id == place.roles.first?.id
    isLast = role.id == place.roles.last?.id
    current = role.isCurrent
    confirmed = role.isConfirmed
    shown = role.isSeen ?? true
    editable = role.isSeen != nil
    pictures = role.projects
    self.open = open
  }

  let title: String
  let line: String?
  let place: String
  let brand: PeopleSchema.ProfileBrand?
  let start: Int?
  let end: Int?
  /// Under the tabs or a title, with no job over it.
  let opensList: Bool
  /// Of the jobs there, which the place's name is over once.
  let isFirst: Bool
  let isLast: Bool
  let current: Bool
  let confirmed: Bool
  let shown: Bool
  let pictures: [PeopleSchema.ProjectPicture]
  let editable: Bool
  let open: (String?) -> Void

  var body: some View {
    UnderPhoto { wordsStart in
      VStack(alignment: .leading, spacing: 8) {
        if editable {
          Button {
            open(nil)
          } label: {
            // A title alone still has 44pt to press, in the room its row leaves around it.
            summary(wordsStart).contentShape(.rect.inset(by: -gapInside / 2))
          }.buttonStyle(.plain)
        } else {
          summary(wordsStart)
        }
        if !pictures.isEmpty { work.padding(.leading, wordsStart) }
      }
    }
    .listBlock()
    .rowInsets(.top, roomOver)
    .rowInsets(.bottom, (isLast ? gapBetween : gapInside) / 2)
    .listRowSeparator(.hidden)
  }

  /// One's own list starts where a visitor's does: its wider gaps are room to press between jobs.
  private var roomOver: CGFloat {
    if opensList { return listSectionGap / 2 }
    return (isFirst ? gapBetween : gapInside) / 2
  }

  /// Between two jobs at one place.
  private var gapInside: CGFloat { editable ? 24 : 12 }

  /// Between two places: twice that, or a job alone on its line belongs to neither.
  private var gapBetween: CGFloat { editable ? Self.ownGap : listSectionGap }

  static let ownGap: CGFloat = 48

  private var work: some View {
    HStack(spacing: 8) {
      ForEach(0..<3, id: \.self) { index in
        if pictures.indices.contains(index) {
          Button {
            open(pictures[index].id)
          } label: {
            ProjectImage(url: pictures[index].imageUrl).aspectRatio(3 / 2, contentMode: .fit)
          }.buttonStyle(.plain).accessibilityLabel(Text(verbatim: pictures[index].title))
        } else {
          Color.clear.aspectRatio(3 / 2, contentMode: .fit)
        }
      }
    }
  }

  private func summary(_ wordsStart: CGFloat) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      if isFirst { placeHeading.foregroundStyle(.mutedForeground).padding(.leading, wordsStart) }
      HStack(alignment: .firstTextBaseline, spacing: 0) {
        if wordsStart > 0 { yearsLine.frame(width: wordsStart, alignment: .leading) }
        AccessibilityStack(alignment: .firstTextBaseline, spacing: 12, stackedSpacing: 2) {
          titleText.typeStyle(Self.titleStyle)
          Spacer(minLength: 0)
          if wordsStart == 0 { yearsLine }
          if editable && !isStacked { chevron }
        }
      }
      if let line {
        Text(verbatim: line).foregroundStyle(.mutedForeground).padding(.leading, wordsStart)
      }
    }
    .typeStyle(.body).frame(maxWidth: .infinity, alignment: .leading)
    // The pictures under it would take its height otherwise, and cut its words short.
    .fixedSize(horizontal: false, vertical: true)
  }

  private static let titleStyle = TypeStyle.reading.weight(.medium)

  /// Its marks join the last word, so none floats beside a title on two lines.
  private var titleText: Text {
    var pieces = LocalizedStringKey.StringInterpolation(literalCapacity: 0, interpolationCount: 5)
    // Read out, a later job there is far from the place's name.
    let spoken = Text(verbatim: isFirst ? title : "\(title), \(place)")
    pieces.appendInterpolation(Text(verbatim: title).accessibilityLabel(spoken))
    if confirmed { join(VerifiedMark.symbol, .success, VerifiedMark.label, to: &pieces) }
    if !shown { join(HiddenOnPage.symbol, .mutedForeground, HiddenOnPage.label, to: &pieces) }
    return Text(LocalizedStringKey(stringInterpolation: pieces))
  }

  private func join(
    _ symbol: Image, _ color: Color, _ label: Text,
    to pieces: inout LocalizedStringKey.StringInterpolation
  ) {
    pieces.appendInterpolation(Text(verbatim: "\u{00A0}"))
    pieces.appendInterpolation(
      Text(symbol).font(.system(size: titleMark)).foregroundStyle(color).accessibilityLabel(label))
  }

  /// Level with the middle of the title's first line.
  private var chevron: some View {
    let capHeight = Self.titleStyle.uiFont(dynamicTypeSize, legibility: legibility).capHeight
    return DisclosureChevron()
      .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
  }

  @ViewBuilder private var placeHeading: some View {
    if let brand, !editable {
      Button {
        router.open(.brand(slug: brand.slug))
      } label: {
        placeName.contentShape(.rect.inset(by: -12))
      }.buttonStyle(.plain)
    } else {
      placeName
    }
  }

  private var placeName: some View {
    HStack(alignment: .top, spacing: 8) {
      if let brand {
        CompanyMark(brand.mark, size: 20)
      } else {
        CompanyMark(place: place, size: 20)
      }
      Text(verbatim: place)
    }
  }

  /// Holds its column on a wide page even when nobody said when.
  private var yearsLine: some View {
    (years ?? Text(verbatim: "")).typeStyle(.body.monospacedDigit())
      .foregroundStyle(.mutedForeground).fixedSize()
  }

  private var years: Text? {
    if current, let start {
      return Text(
        "\(String(start)) – now", tableName: "People", comment: "A current job’s start year.")
    }
    if let start, let end, start != end { return Text(verbatim: "\(start) – \(end)") }
    return (start ?? end).map { Text(verbatim: String($0)) }
  }
}

/// What's under a person's photo, told where the words beside it start: past the photo on a wide
/// page, and at the page's edge on a phone's, whose words are under it (`ProfileTop`).
struct UnderPhoto<Content: View>: View {
  @ScaledMetric(relativeTo: .body) private var photo = ProfileTopMetrics.photo
  @ViewBuilder let content: (_ wordsStart: CGFloat) -> Content

  var body: some View {
    WideOrPhone {
      content(photo + ProfileTopMetrics.gap)
    } phone: {
      content(0)
    }
  }
}

struct HiddenOnPage: View {
  static let symbol = Image(systemName: "eye.slash")
  static let label = Text(
    "Only you see this", tableName: "People", comment: "This item is hidden from visitors.")

  var body: some View {
    Self.symbol.foregroundStyle(.mutedForeground).accessibilityLabel(Self.label)
  }
}

/// Over where someone studied, under where they worked: in one line of time a degree reads as one
/// more job.
struct EducationTitle: View {
  static var name: Text {
    Text(
      "Education", tableName: "People",
      comment: "On somebody's page, over the schools and courses, under their jobs.")
  }

  /// Under a button that adds a job, whose jobs are further apart than a visitor's.
  var isOwn = false

  var body: some View {
    SectionTitle(Self.name, role: .section).rowInsets(.top, isOwn ? 52 : 24)
      .listRowSeparator(.hidden)
  }
}

struct ProjectImage: View {
  let url: String?
  @Environment(\.imageLoader) private var images
  var body: some View {
    RoundedRectangle(cornerRadius: Radius.xl).fill(.muted)
      .overlay {
        if let url = url.flatMap(URL.init(string:)), let images {
          ArtworkImage(loader: images, token: nil, url: url) { phase in
            if case .loaded(let image) = phase {
              image.resizable().scaledToFill()
            } else {
              Color.clear
            }
          }
        } else {
          Image(systemName: "photo").foregroundStyle(.mutedForeground)
        }
      }.clipShape(RoundedRectangle(cornerRadius: Radius.xl)).accessibilityHidden(true)
  }
}

struct ProjectTile: View {
  let title: String
  let line: String?
  let url: String?
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let url { ProjectImage(url: url).aspectRatio(3 / 2, contentMode: .fit) }
      Text(verbatim: title).typeStyle(.rowTitle)
      if let line { Text(verbatim: line).foregroundStyle(.mutedForeground).typeStyle(.body) }
    }.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
  }
}

func personSkillName(_ name: String?, _ language: String?) -> String {
  name ?? language.map { Locale.current.languageTitle($0) } ?? ""
}

func personSkillLevel(_ level: String?, _ course: String?) -> String? {
  level ?? course.flatMap(CourseLevel.init(rawValue:)).map { String(localized: $0.localizedTitle) }
}

struct SkillWork: View {
  let pictures: [PeopleSchema.ProjectPicture]
  let brands: [PeopleSchema.ProfileBrand]

  var body: some View {
    let shown = pictures.prefix(3)
    HStack(spacing: 6) {
      ForEach(shown, id: \.id) { picture in
        ProjectImage(url: picture.imageUrl).frame(width: 48, height: 32)
      }
      ForEach(brands.prefix(3 - shown.count), id: \.slug) { brand in
        CompanyMark(brand.mark, size: 32)
      }
    }.accessibilityHidden(true)
  }
}

extension PageSkill {
  var skillFacts: [String] {
    var result = [String]()
    if let level = personSkillLevel(level?.rawValue, courseLevel?.rawValue) { result.append(level) }
    if test != nil {
      result.append(
        String(localized: "Tested", table: "People", comment: "A skill backed by a passed test."))
    } else if let lessons {
      result.append(planLessonCount(lessons.count))
    }
    if let day = test?.testedOn ?? lessons?.finishedOn {
      result.append(PlanDate.format(day, .rowMonth, today: day, year: .always))
    }
    return result
  }
}

struct PersonSkillLabel: View {
  init(_ skill: some PageSkill) {
    name = personSkillName(skill.name, skill.targetLanguage)
    tested = skill.test != nil
    facts = skill.skillFacts
  }

  let name: String
  let tested: Bool
  let facts: [String]

  var body: some View {
    HStack(spacing: 10) {
      if tested {
        Image(systemName: "checkmark").foregroundStyle(.success).accessibilityHidden(true)
      }
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: name).typeStyle(.rowTitle)
        if !facts.isEmpty { FactSegments(facts).typeStyle(.meta).foregroundStyle(.mutedForeground) }
      }
    }.frame(maxWidth: .infinity, alignment: .leading)
  }

}

enum InterestKind: String, CaseIterable {
  case read, watch, listen, play
  case activity = "do"
  case use
  var icon: String {
    switch self {
    case .read: "book"
    case .watch: "tv"
    case .listen: "headphones"
    case .play: "puzzlepiece"
    case .activity: "party.popper"
    case .use: "wrench"
    }
  }
  var title: Text {
    switch self {
    case .read:
      Text("Read", tableName: "People", comment: "[read-interest] A kind of interest: books.")
    case .watch: Text("Watch", tableName: "People", comment: "[watch-interest] What you watch.")
    case .listen:
      Text("Listen", tableName: "People", comment: "[listen-interest] What you listen to.")
    case .play: Text("Play", tableName: "People", comment: "[play-interest] What you play.")
    case .activity: Text("Do", tableName: "People", comment: "[do-interest] Activities you do.")
    case .use: Text("Use", tableName: "People", comment: "[use-interest] Things you use.")
    }
  }
}

struct InterestLabel: View {
  let verb: String
  let title: String
  let line: String?
  var body: some View {
    if let kind = InterestKind(rawValue: verb) {
      HStack(spacing: 12) {
        Image(systemName: kind.icon).accessibilityLabel(kind.title)
        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: title).typeStyle(.rowTitle)
          if let line { Text(verbatim: line).foregroundStyle(.mutedForeground).typeStyle(.meta) }
        }
      }.frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
