#if DEBUG
  import SwiftUI

  /// `ZOONK_DEBUG_GALLERY=1` opens every color role and shared piece in one scroll, the native side
  /// of main's `/design` and Android's `GalleryActivity`, to check light, dark, more contrast,
  /// accessibility sizes and right to left in a few screenshots. `=buttons`, `=lists` and the other
  /// section names open at that section; `=challenge` plays a case with a chart; `=composer` opens
  /// the buddy's composer, ready to type in; `=unitPlan` (`=unitPlanDone`) a unit whose plan leaves
  /// lessons out (one of them done); `=plainResult` a set of questions with no duel, just finished.
  struct DebugComponentGallery: ViewModifier {
    /// Also a launch argument (`-ZOONK_DEBUG_GALLERY lists`), which device tools can pass.
    private let section = debugLaunchValue("ZOONK_DEBUG_GALLERY")

    func body(content: Content) -> some View {
      if let section {
        content.fullScreenCover(isPresented: .constant(true)) {
          NavigationStack {
            if section == "lessonGate" || section == "lessonGateLater" {
              DebugLessonGate(opensIn: section == "lessonGate" ? 20 : 5 * 86_400)
            } else if section == "limits" {
              DebugLimits()
            } else if section == "todayNotices" {
              DebugTodayNotices()
            } else if section == "rowStack" {
              DebugRowStack()
            } else if section == "challenge" {
              DebugChallenge()
            } else if section == "plainResult" {
              DebugPlainCheckpointResult()
            } else if section == "duelHit" || section == "duelBlocked" {
              DebugDuelAnswer(hit: section == "duelHit")
            } else if section == "composer" {
              DebugComposer()
            } else if section == "lessonBar" {
              DebugLessonBar()
            } else if section == "pronunciation" {
              DebugPronunciation()
            } else if section == "emptyCatalog" {
              DebugEmptyCatalog()
            } else if section == "unitPlan" || section == "unitPlanDone" {
              DebugUnitPlan(doneLeftOut: section == "unitPlanDone")
            } else if let writing = DebugLessonWait.writing(section) {
              DebugLessonWait(
                writing: writing, kind: section.hasPrefix("challenge") ? .challenge : .lesson)
            } else {
              ComponentGallery(start: section)
            }
          }
          .zoonkStyles()
        }
      } else {
        content
      }
    }
  }

  private struct ComponentGallery: View {
    let start: String

    var body: some View {
      ScrollViewReader { proxy in
        ZoonkList {
          PageHeader(
            Text(verbatim: "Design system"), chip: Chip(Text(verbatim: "Tue, Nov 3 · Debug")),
            supporting: Text(verbatim: "Every role and shared piece, as main's /design.")
          ) {
            Text(verbatim: "43 min")
              .typeStyle(.readout)
          }

          GallerySection(id: "colors", title: "Color roles") { ColorRoleSwatches() }
          GallerySection(id: "text", title: "Neutral text") { NeutralText() }
          GallerySection(id: "buttons", title: "Buttons") { Buttons() }
          GallerySection(id: "busy", title: "Busy") { BusySamples() }
          GallerySection(id: "chips", title: "Chips and subjects") { Chips() }
          ListSample()
          GallerySection(id: "rowLine", title: "Row line") { RowLine() }
          GallerySection(id: "panels", title: "Panels and tiles") { Panels() }
          GallerySection(id: "meters", title: "Meters") { Meters() }
          GallerySection(id: "waits", title: "Waits") { Waits() }
          GallerySection(id: "recordCue", title: "Record cue") { RecordCues() }
          GallerySection(id: "marks", title: "Marks, kinds and belts") { Marks() }
          GallerySection(id: "options", title: "Answer options") { Options() }
          GallerySection(id: "shownAnswers", title: "Answers shown after the fact") {
            ShownAnswers()
          }
          GallerySection(id: "choices", title: "Choice list") { Choices() }
          GallerySection(id: "checks", title: "Check list") { Choices(picks: .several) }
          GallerySection(id: "checksSaving", title: "Check list saving") {
            Choices(picks: .several).disabled(true)
          }
          GallerySection(id: "cards", title: "Card rows") { CardRows() }
          GallerySection(id: "cardsSaving", title: "Card rows saving") {
            CardRows().disabled(true)
          }
          GallerySection(id: "match", title: "Match cards") { MatchCards() }
          GallerySection(id: "questionBar", title: "Question bar") { QuestionBar() }
          GallerySection(id: "code", title: "Code") { Code() }
          GallerySection(id: "fields", title: "Fields") { Fields() }
          GallerySection(id: "mindMaps", title: "Mind map rows") { MindMapRows() }
          GallerySection(id: "planDates", title: "Plan path dates") { PlanPathDates() }
          GallerySection(id: "charts", title: "Lesson charts") { LessonCharts() }
          GallerySection(id: "maps", title: "Lesson maps") { LessonMaps() }
        }
        .navigationTitle(Text(verbatim: "Design system"))
        .barTitleAfterHero("Design system")
        .onAppear {
          proxy.scrollTo(start, anchor: .top)
        }
      }
    }
  }

  private struct GallerySection<Content: View>: View {
    let id: String
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
      Section {
        content
      } header: {
        SectionTitle(Text(verbatim: title)) {
          Text(verbatim: id)
        }
      }
      .id(id)
    }
  }

  /// Charts with more series than the prompt aims for, where telling them apart is hardest.
  private struct LessonCharts: View {
    private static let regions: [(String, [Double])] = [
      ("Norte", [12, 18, 24, 31]), ("Nordeste", [20, 22, 19, 27]), ("Sudeste", [8, 14, 22, 16]),
      ("Sul", [28, 25, 30, 36]), ("Centro-Oeste", [15, 11, 13, 21]),
      ("Capital", [33, 29, 26, 24]), ("Interior", [5, 9, 12, 10]), ("Litoral", [24, 31, 35, 40]),
    ]

    private static func visual(_ json: [String: Any]) -> LessonVisual? {
      (try? JSONSerialization.data(withJSONObject: json)).flatMap {
        try? JSONDecoder().decode(LessonVisual.self, from: $0)
      }
    }

    private static func chart(_ style: String, series: Int) -> LessonVisual? {
      visual([
        "kind": "chart", "chart": style, "title": "Ofícios por região", "categoryLabel": "Mês",
        "valueLabel": "Ofícios", "categories": ["Jan", "Fev", "Mar", "Abr"],
        "series": regions.prefix(series).map { ["name": $0.0, "values": $0.1] },
      ])
    }

    private static func points(_ values: [(Double, Double, String?)]) -> [[String: Any]] {
      values.map { ["x": $0.0, "y": $0.1, "label": $0.2 ?? NSNull()] }
    }

    private static let cutLine = visual([
      "kind": "chart", "chart": "line", "title": "Average fill weight by hour",
      "categoryLabel": "Hour", "valueLabel": "Fill weight", "unit": "g", "axisStart": 490,
      "categories": ["8:00", "9:00", "10:00", "11:00", "12:00", "13:00"],
      "series": [["name": "Line 3", "values": [499, 501, 500, 502, 504, 506]]],
    ])

    private static let scatter = visual([
      "kind": "plot", "title": "Study hours and exam scores", "xLabel": "Study time",
      "xUnit": "h", "yLabel": "Score", "yUnit": "%",
      "series": [
        [
          "name": "Class A", "mark": "points",
          "points": points([
            (2, 58, nil), (3.5, 64, nil), (5, 71, nil), (5, 66, nil), (7, 78, "Ana"),
            (9, 84, nil), (11, 52, "Bruno"),
          ]),
        ],
        [
          "name": "Class B", "mark": "points",
          "points": points([
            (1, 49, nil), (4, 61, nil), (6, 69, nil), (8, 74, nil), (10, 88, "Caio"),
          ]),
        ],
      ],
      "references": [["label": "Pass mark", "y": 60]],
    ])

    private static let control = visual([
      "kind": "plot", "title": "Line 3 fill weight, last 8 hours", "xLabel": "Hour of shift",
      "yLabel": "Fill weight", "yUnit": "g",
      "series": [
        [
          "name": "Line 3", "mark": "lineWithPoints",
          "points": points([
            (1, 500.4, nil), (2, 499.1, nil), (3, 501.2, nil), (4, 500.8, nil), (5, 502.9, nil),
            (6, 503.6, nil), (7, 504.8, nil), (8, 506.3, "Hour 8"),
          ]),
        ]
      ],
      "references": [
        ["label": "Upper limit", "y": 506], ["label": "Target", "y": 500],
        ["label": "Lower limit", "y": 494],
      ],
    ])

    private static let timed = visual([
      "kind": "plot", "title": "A cyclist's distance over time", "xLabel": "Time",
      "xUnit": "min", "yLabel": "Distance", "yUnit": "km", "source": "Strava export, May 2026",
      "series": [
        [
          "name": "Rider", "mark": "line",
          "points": points([
            (0, 0, nil), (5, 2.1, nil), (7, 2.9, nil), (20, 7.4, "Stop"), (26, 7.4, nil),
            (40, 13.2, nil),
          ]),
        ]
      ],
      "references": [],
    ])

    private static let crowded = visual([
      "kind": "plot", "title": "Boiling point by altitude", "xLabel": "Altitude",
      "xUnit": "m", "yLabel": "Boiling point", "yUnit": "°C",
      "series": [
        [
          "name": "Cities", "mark": "points",
          "points": points([
            (0, 100, "Rio de Janeiro"), (60, 99.8, "Santos"), (120, 99.6, "Lisbon"),
            (2_240, 92.5, "Mexico City"), (2_850, 90.6, "Quito"), (3_640, 87.9, "La Paz"),
          ]),
        ]
      ],
      "references": [],
    ])

    private let visuals =
      [("bar", 5), ("line", 5), ("bar", 8), ("line", 8)].compactMap {
        LessonCharts.chart($0.0, series: $0.1)
      } + [cutLine, scatter, control, timed, crowded].compactMap(\.self)

    var body: some View {
      VStack(alignment: .leading, spacing: 32) {
        ForEach(Array(visuals.enumerated()), id: \.offset) { _, visual in
          LessonVisualView(visual: visual)
        }
      }
    }
  }

  /// Each fixture map in a lesson, the tall one as a question's stimulus, and one whose drawing
  /// doesn't exist, as a failed load shows it.
  private struct LessonMaps: View {
    @Environment(BaseMapStore.self) private var maps: BaseMapStore?

    private static let missing: LessonMapVisual = {
      let map = DebugLessonMaps.literacyByRegion
      return LessonMapVisual(
        title: map.title, baseMapId: "missing-map", scale: map.scale, unit: map.unit,
        classes: map.classes, source: map.source)
    }()

    var body: some View {
      VStack(alignment: .leading, spacing: 32) {
        ForEach(Array(DebugLessonMaps.all.enumerated()), id: \.offset) { _, map in
          LessonVisualView(visual: .map(map))
        }

        LessonVisualView(visual: .map(DebugLessonMaps.literacy), isQuestion: true)
        LessonVisualView(visual: .map(Self.missing))
      }
      .task {
        await maps?.load(Set((DebugLessonMaps.all + [Self.missing]).map(\.baseMapId)))
      }
    }
  }

  private struct ColorRoleSwatches: View {
    private let roles: [(String, Color)] = [
      ("background", Color(.background)), ("card", .card), ("muted", .muted),
      ("surface-3", .surface3), ("border", .border), ("input", .input),
      ("foreground", Color(.foreground)), ("muted-fg", .mutedForeground), ("faint", .faint),
      ("primary", Color(.primary)), ("selected-tint", .selectedTint), ("success", .success),
      ("destructive", .destructive), ("warning", .warning), ("brain", .brain),
      ("energy", .energy), ("kind-review", LearnKind.review.color),
      ("kind-mock", LearnKind.mock.color), ("kind-conv", LearnKind.conversation.color),
      ("kind-map", LearnKind.mindMap.color), ("viz-accent", .vizAccent),
      ("viz-highlight", .vizHighlight), ("viz-secondary", .vizSecondary),
      ("viz-series-4", .vizSeries4), ("viz-series-5", .vizSeries5), ("viz-series-6", .vizSeries6),
      ("viz-step-1", .vizStep1), ("viz-step-2", .vizStep2), ("viz-step-3", .vizStep3),
      ("viz-step-4", .vizStep4), ("viz-step-5", .vizStep5),
    ]

    var body: some View {
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 72), spacing: 8)], spacing: 8) {
        ForEach(roles, id: \.0) { name, color in
          VStack(spacing: 4) {
            RoundedRectangle(cornerRadius: Radius.md, style: .continuous)
              .fill(color)
              .overlay(
                RoundedRectangle(cornerRadius: Radius.md, style: .continuous).strokeBorder(.border)
              )
              .frame(height: 36)
            Text(verbatim: name)
              .typeStyle(.small)
              .foregroundStyle(.mutedForeground)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }
        }
      }
      .padding(.vertical, 8)
    }
  }

  private struct NeutralText: View {
    var body: some View {
      ForEach(
        [("background", Color(.background)), ("card", Color.card), ("muted", Color.muted)],
        id: \.0
      ) { name, surface in
        VStack(alignment: .leading, spacing: 2) {
          Text(verbatim: "Foreground on \(name)").foregroundStyle(Color(.foreground))
          Text(verbatim: "Muted foreground on \(name)").foregroundStyle(.mutedForeground)
          Text(verbatim: "Faint on \(name)").foregroundStyle(.faint)
          HStack(spacing: 12) {
            Text(verbatim: "Progress").foregroundStyle(.successText)
            Text(verbatim: "Wrong").foregroundStyle(.destructiveText)
            Text(verbatim: "Look here").foregroundStyle(.warningText)
            Text(verbatim: "Brain Power").foregroundStyle(.brainText)
          }
          .typeStyle(.note)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(surface, in: .rect(cornerRadius: Radius.lg))
      }
    }
  }

  private struct Buttons: View {
    var body: some View {
      VStack(alignment: .leading, spacing: 12) {
        Button {
        } label: {
          Text(verbatim: "Continue session").frame(maxWidth: .infinity)
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)

        Button {
        } label: {
          Text(verbatim: "I don't know yet").frame(maxWidth: .infinity)
        }
        .buttonStyle(.outline)
        .controlSize(.large)

        ButtonRow {
          Button(String("Adjust plan")) {}.buttonStyle(.outline)
          Button(String("Not now")) {}.buttonStyle(.ghost)
          Button(String("Remove"), role: .destructive) {}.buttonStyle(.outline)
        }

        ButtonRow(spacing: 8) {
          Button(String("View")) {}.buttonStyle(.outline).controlSize(.small)
          Button(String("Save")) {}.buttonStyle(.mainAction).controlSize(.small)
          Button(String("Disabled")) {}.buttonStyle(.mainAction).controlSize(.small).disabled(true)
          Button(String("Off")) {}.buttonStyle(.outline).controlSize(.small).disabled(true)
        }

        ButtonRow(spacing: 8) {
          Button(String("Send"), systemImage: "arrow.up") {}
            .labelStyle(.iconOnly).buttonStyle(.mainAction.icon).controlSize(.small)
          Button(String("Ask"), systemImage: "questionmark.bubble") {}
            .labelStyle(.iconOnly).buttonStyle(.outline.icon)
        }

        Toggle(String("A switch"), isOn: .constant(true))
          .tint(.success)
      }
      .padding(.vertical, 8)
    }
  }

  /// Each one busy as its request runs: the spinner in its icon's place (or over the label of one
  /// without an icon), and beside it a button waiting on that request, disabled.
  private struct BusySamples: View {
    var body: some View {
      VStack(alignment: .leading, spacing: 12) {
        BusyButton(isBusy: true, icon: .play) {
        } label: {
          Text(verbatim: "Continue session")
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
        .buttonSizing(.flexible)

        ButtonRow {
          BusyButton(isBusy: true, icon: .forward) {
          } label: {
            Text(verbatim: "Next")
          }
          .buttonStyle(.mainAction)

          BusyButton(isBusy: false, icon: .notSure) {
          } label: {
            Text(verbatim: "I'm not sure")
          }
          .buttonStyle(.outline)
          .disabled(true)
        }
        .controlSize(.large)

        BusyButton(isBusy: true, icon: .notSure) {
        } label: {
          Text(verbatim: "I don't know yet")
        }
        .buttonStyle(.outline)
        .controlSize(.large)
        .buttonSizing(.flexible)

        ButtonRow {
          BusyButton(isBusy: true, icon: .undo) {
          } label: {
            Text(verbatim: "Undo")
          }
          .buttonStyle(.outline)
          BusyButton(isBusy: true, icon: .dismiss) {
          } label: {
            Text(verbatim: "Not now")
          }
          .buttonStyle(.ghost)
          BusyButton(isBusy: true, role: .destructive, icon: .stop) {
          } label: {
            Text(verbatim: "Stop")
          }
          .buttonStyle(.outline)
        }
        .controlSize(.small)

        ButtonRow(spacing: 8) {
          BusyButton(isBusy: true) {
          } label: {
            Text(verbatim: "Load earlier messages")
          }
          .buttonStyle(.outline)

          BusyButton(isBusy: true) {
          } label: {
            Label(String("Send"), systemImage: "arrow.up")
          }
          .labelStyle(.iconOnly).buttonStyle(.mainAction.icon)
        }
      }
      .padding(.vertical, 8)

      Button {
      } label: {
        ListRow(Text(verbatim: "Porcentagem e descontos")) {
          KindMark(kind: .lesson)
        } trailing: {
          Text(verbatim: "5 min").coveredBySpinner(true, alignment: .trailing)
        }
      }

      Button {
      } label: {
        ListRow(Text(verbatim: "Frações equivalentes")) {
          KindMark(kind: .lesson)
        } trailing: {
          Text(verbatim: "8 min")
        }
      }
      .disabled(true)

      BusyButton(isBusy: true, icon: .play, isRow: true) {
      } label: {
        Text(verbatim: "Study 10 more minutes")
      }

      BusyButton(isBusy: true, isRow: true) {
      } label: {
        Text(verbatim: "Show more")
      }
    }
  }

  private struct Fields: View {
    @State private var name = "Ana Souza"
    @State private var email = "ana@"
    @State private var message = ""

    var body: some View {
      FormField(title: Text(verbatim: "Name")) {
        TextField(String("Name"), text: $name)
      } hint: {
        Text(verbatim: "How Zoonk and your buddy call you")
      }

      FormField(title: Text(verbatim: "Email"), isInvalid: true) {
        TextField(String("Email"), text: $email)
      } hint: {
        Text(verbatim: "Enter a valid email address")
          .foregroundStyle(.destructiveText)
      }

      FormField(title: Text(verbatim: "Focused"), isFocused: true) {
        TextField(String("Focused"), text: $name)
      }

      FormField(title: Text(verbatim: "Message")) {
        MultilineTextField(
          text: $message, prompt: Text(verbatim: "What happened?"),
          label: Text(verbatim: "Message")
        )
        .lineLimit(3...5)
      }

      ForEach([false, true], id: \.self) { isFocused in
        HStack {
          Text(verbatim: isFocused ? "Speak Spanish for a job interview" : "I want to learn…")
            .foregroundStyle(isFocused ? Color(.foreground) : .faint)
            .frame(maxWidth: .infinity, alignment: .leading)
          Button(String("Build my plan")) {}.buttonStyle(.mainAction)
        }
        .padding(.leading, 16)
        .padding(6)
        .inputPanel(isFocused: isFocused)
      }
    }
  }

  private struct Chips: View {
    var body: some View {
      VStack(alignment: .leading, spacing: 8) {
        FlowLayout(spacing: 8) {
          Text(verbatim: "Plus").chip()
          Text(verbatim: "1 week").chip()
          ForEach(CourseCategory.allCases, id: \.self) { subject in
            CourseSubjectLabel(subject: subject)
          }
        }

        Text(verbatim: "A sentence in a chip, such as a lesson screen's eyebrow, takes more lines")
          .chip(wraps: true)

        FlowLayout(spacing: 8) {
          ToggleChip(Text(verbatim: "Listening"), isOn: true) {}
          ToggleChip(Text(verbatim: "Speaking"), isOn: false) {}
          ToggleChip(Text(verbatim: "New words"), isOn: true) {}.disabled(true)
          ToggleChip(Text(verbatim: "I learn best with examples"), isOn: false, words: .answer) {}
          ToggleChip(Text(verbatim: "Short lessons"), isOn: true, words: .answer) {}
        }
      }
      .padding(.vertical, 8)
    }
  }

  private struct ListSample: View {
    var body: some View {
      Section {
        ListRow(
          Text(verbatim: "Porcentagem e descontos"),
          description: Text(verbatim: "Matemática · often tested")
        ) {
          KindMark(kind: .lesson)
        } trailing: {
          Text(verbatim: "5 min")
        }
        .currentRow()

        ListRow(Text(verbatim: "Aumento seguido de desconto")) {
          KindMark(kind: .lesson)
        } trailing: {
          Text(verbatim: "5 min")
        }

        ListRow(Text(verbatim: "Practice mistakes")) {
          KindMark(kind: .mistakes)
        } trailing: {
          Text(verbatim: "3 min")
        }

        ListRow(Text(verbatim: "Juros compostos"), number: 3) {
        } trailing: {
          DisclosureChevron()
        }

        ListRow(Text(verbatim: "Unit 2 · Porcentagem")) {
        } trailing: {
          DisclosureChevron(foldIsOpen: true)
        }

        NavigationLink {
          Text(verbatim: "Memory")
        } label: {
          ListRow(Text(verbatim: "Memory"), description: Text(verbatim: "4 things Zu knows"))
        }

        Toggle(String("Daily reminder"), isOn: .constant(false))
          .tint(.success)
      } header: {
        SectionTitle(Text(verbatim: "Lists")) {
          Text(verbatim: "3 of 8")
        }
      } footer: {
        SectionFooter {
          Text(verbatim: "A note under the list, in muted foreground.")
        }
      }
      .id("lists")
    }
  }

  /// A row's value against its label and its chevron: one line, a title that wraps, a note under
  /// it, and values without capitals, which sit where "Off" does.
  private struct RowLine: View {
    var body: some View {
      row(Text(verbatim: "Reminders"), value: "Off")
      row(Text(verbatim: "When ownership is diluted and new shares are sold"), value: "2 days")
      row(Text(verbatim: "Memory"), description: Text(verbatim: "4 things Zu knows"), value: "yes")
      row(Text(verbatim: "Lessons studied"), value: "12")
    }

    private func row(_ title: Text, description: Text? = nil, value: String) -> some View {
      NavigationLink {
        title
      } label: {
        ListRow(title, description: description) {
        } trailing: {
          Text(verbatim: value)
        }
      }
    }
  }

  /// Main's `CheckList` in `divided-rows`, as the Plan's exam choice slot draws it: a row takes a
  /// tap from edge to edge.
  private struct DividedChecks: View {
    @State private var picked: Set<String> = ["Biology"]

    var body: some View {
      DividedRows {
        ForEach(["Biology", "Law", "Health sciences"], id: \.self) { name in
          ChoiceRow(Text(verbatim: name), picks: .several, isPicked: picked.contains(name)) {
            if picked.contains(name) {
              picked.remove(name)
            } else {
              picked.insert(name)
            }
          }
        }
      }
    }
  }

  private struct Panels: View {
    var body: some View {
      GroupBox {
        Text(
          verbatim:
            "Você faz cursinho aos sábados de manhã. Quer que o sábado vire dia de descanso?"
        )
        .foregroundStyle(.mutedForeground)
        Button(String("View")) {}.buttonStyle(.outline).controlSize(.small)
      } label: {
        Label(String("A notice"), systemImage: "sparkle")
      }

      HStack(alignment: .top, spacing: 12) {
        ChartTooltip(detail: ChartPointDetail(label: "25 Oct", value: "13 activities"))
        ChartTooltip(
          detail: ChartPointDetail(
            label: "Friday", value: "71%", note: "7 answers, needs 10 to count"))
      }

      DividedRows {
        StatRow(title: Text(verbatim: "Right answers"), value: "71%") {
          RowSymbol("checkmark.circle").foregroundStyle(.success)
        } drawing: {
          StatRowMeter(share: 0.71, color: .success)
        }
      }

      DividedChecks()

      ForEach(
        [
          ("Correct!", VerdictTone.right), ("Not graded", .neutral), ("Almost there", .almost),
          ("Not quite", .wrong),
        ], id: \.0
      ) { title, tone in
        VerdictBar(tone: tone) {
          VerdictBarHeader(Text(verbatim: title)) {
            if tone == .right {
              VerdictBarStreak(count: 3)
            } else if tone == .almost {
              VerdictBarCount(right: 2, total: 3)
            } else if tone == .wrong {
              VerdictBarSave(save: .saved)
            }
          }

          if tone == .wrong {
            VerdictBarAnswer(
              text: VerdictDiff.text([
                .init(kind: .same, text: "Je "), .init(kind: .wrong, text: "suis"),
                .init(kind: .right, text: "ai"), .init(kind: .same, text: " faim"),
              ]),
              spoken: "J'ai faim")
          }

          VerdictBarReason { Text(verbatim: "Hunger is something you have in French.") }
          VerdictExplainRow {}
        }
        .padding(16)
        .background(tone.tint, in: .rect(cornerRadius: Radius.lg))
      }
    }
  }

  /// A run's wait at a few points, from events stamped as a real run's are, without running one.
  private struct Waits: View {
    var body: some View {
      VStack(alignment: .leading, spacing: 32) {
        GenerationTimeline(wait: DebugLessonWait.sample(reported: 3))
        GenerationTimeline(
          wait: DebugLessonWait.sample(reported: 1), failure: .generation, act: {})
        GenerationTimeline(
          wait: DebugLessonWait.sample(reported: 3), failure: .connection, act: {})
        GenerationTimeline(wait: DebugLessonWait.sample(reported: 3).finished)
      }
      .padding(.vertical, 8)
    }
  }

  private struct RecordCues: View {
    private let voice = (0..<60).map { abs(sin(Double($0) * 0.55)) * (0.35 + Double($0 % 7) / 10) }

    var body: some View {
      VStack(alignment: .leading, spacing: 16) {
        RecordCue(phase: .before)
        RecordCue(phase: .gettingReady)
        RecordCue(phase: .live)
        RecordCue(phase: .live, levels: voice)
        RecordCue(phase: .checking)
          .border(Color.border)
      }
      .padding(.vertical, 8)
    }
  }

  /// Each state of a chapter's map row, where it shows. A drawn map's thumbnail needs a real one.
  private struct MindMapRows: View {
    var body: some View {
      Group {
        ForEach(Array(Self.chapterStates.enumerated()), id: \.offset) { _, map in
          MindMapRow(goalId: "debug", map: map, place: .chapter)
        }

        MindMapRow(goalId: "debug", map: Self.map(.drawing, id: "finish"), place: .finish)
        MindMapRow(goalId: "debug", map: Self.map(.ready, id: "finish-text"), place: .finish)
        MindMapRow(
          goalId: "debug", map: Self.map(.available, id: "library", lessons: 3), place: .library)
        MindMapRow(goalId: "debug", map: Self.map(.ready, id: "library-text"), place: .library)

        ForEach(Array(Self.refusals.enumerated()), id: \.offset) { _, refusal in
          LimitNotice(limit: refusal.limit, words: refusal.words(now:))
            .controlSize(.small)
        }
      }
      .mindMapSaveVisit()
    }

    private static let refusals = [
      MindMapLimit(limit: .limitReached(period: .day, tier: .free), resource: .mindMap),
      MindMapLimit(limit: .limitReached(period: .day, tier: .free), resource: .lessons),
      MindMapLimit(limit: .limitReached(period: .day, tier: .free), resource: .aiSpend),
      MindMapLimit(
        limit: .usedUp(tier: .free, availableAt: .now.addingTimeInterval(3 * 86_400)),
        resource: .chapterLessons),
      MindMapLimit(limit: .limitReached(period: .total, tier: .free), resource: .chapterLessons),
    ]

    private static let chapterStates = [
      map(.available, id: "available"), map(.available, id: "lessons", lessons: 3),
      map(.writingLessons, id: "writing", lessons: 3), map(.drawing, id: "drawing"),
      map(.ready, id: "text"), map(.failed, id: "failed"),
    ]

    private static func map(
      _ status: ChapterMindMap.Status, id: String, lessons: Int = 0
    ) -> ChapterMindMap {
      ChapterMindMap(
        chapterId: "debug-\(id)", image: nil, lessonsToWrite: lessons, outline: nil, position: 3,
        saved: false, status: status, subject: nil, title: "Porcentagem e descontos")
    }
  }

  /// Each value a date's place on the Plan's path shows: a date in the data face, words in the
  /// text face at the date's size.
  private struct PlanPathDates: View {
    private static func row(_ phase: PlanPhase, end: PhaseEnd) -> some View {
      ListRow(Text(phase.label)) {
        StatusMark(status: phase.mark)
      } trailing: {
        end.when.foregroundStyle(.mutedForeground)
      }
    }

    var body: some View {
      Group {
        Self.row(
          Self.phase(0),
          end: PhaseEnd("2027-02-16", estimate: false, grain: .day, today: "2026-11-14"))
        Self.row(
          Self.phase(1),
          end: PhaseEnd("2027-06-01", estimate: true, grain: .month, today: "2026-11-14"))
        Self.row(
          Self.phase(2),
          end: PhaseEnd("2030-05-01", estimate: true, grain: .year, today: "2026-11-14"))
        Self.row(Self.phase(3), end: .later)

        // A phase with a line under its name, and a folded one, as the path draws them.
        ListRow(
          Text(verbatim: "Foundations").fontWeight(.semibold),
          description: Text(
            "Continues \(PlanDate.text("2026-11-16", today: "2026-11-14"))",
            tableName: "Plan")
        ) {
          StatusMark(status: .next)
        } trailing: {
          PlanWhen.date(Text(verbatim: "18 Feb 2027"))
        }
        .disclosureChevron()

        DisclosureGroup(isExpanded: .constant(true)) {
          EmptyView()
        } label: {
          ListRow(Text(verbatim: "Fill the gaps")) {
            StatusMark(status: .todo)
          } trailing: {
            PlanWhen.date(Text(verbatim: "14 Jul 2027"))
          }
        }

        ForEach(Array(Self.challengeDays.enumerated()), id: \.offset) { _, when in
          PlanChallengeLabel(when: when, isLanguage: false)
        }

        ForEach(Array(Self.finishDays.enumerated()), id: \.offset) { _, when in
          PlanMarkedRow(title: Text(verbatim: "ENEM 2027"), when: when) {
            Image(systemName: "flag")
          }
        }

        // A goal named in a script and an emoji Geist doesn't draw.
        PlanMarkedRow(title: Text(verbatim: "日本語の練習 🎯"), when: .words(Text(verbatim: "Today"))) {
          Image(systemName: "flag")
        }
      }
      // As the path: once a phase opens, every row keeps the chevron's column.
      .keepsChevronColumn()
    }

    private static let challengeDays: [PlanWhen] = [
      .date(PlanDate.estimateText("2027-02-16", today: "2026-11-14")),
      .words(Text(verbatim: "Today")),
      .words(Text(verbatim: "Next time")),
      .words(Text(verbatim: "Won")),
    ]

    private static let finishDays: [PlanWhen] = [
      .date(PlanDate.estimateText("2027-11-14", today: "2026-11-14")),
      .words(Text(verbatim: "Date to be confirmed")),
    ]

    private static func phase(_ index: Int) -> PlanPhase {
      let json = """
        { "notPlannedReason":null,"challengeLeftOut": false, "chapters": [], "checkpoint": null, "endDate": null,
          "index": \(index), "kind": "learn", "lessonsDone": 0, "lessonsTotal": 10,
          "mocks": { "count": 0, "nextDate": null }, "name": "\(index == 0 ? "Foundations" : "Fill the gaps")",
          "startDate": "2027-02-17", "state": "\(index == 0 ? "current" : "upcoming")" }
        """
      return try! JSONDecoder().decode(PlanPhase.self, from: Data(json.utf8))
    }
  }

  /// `ZOONK_DEBUG_GALLERY=emptyCatalog` opens the catalog on a category with no courses.
  private struct DebugEmptyCatalog: View {
    @State private var catalog = CourseCatalogStore(
      api: EmptyCatalogAPI(), language: "en", cache: AppCache(session: .preview()))
    @State private var category: CourseCategory? = .law

    var body: some View {
      AllCoursesView(category: $category)
        .environment(catalog)
        .barTitleAfterHero(String(localized: catalogTitle(category)))
    }
  }

  private struct EmptyCatalogAPI: CourseCatalogAPIClient {
    func countCourses(language: String) async throws -> CourseCategoryCounts {
      CourseCategoryCounts(counts: [.science: 12, .languages: 8, .math: 5], total: 25)
    }

    func listCourses(query: CourseCatalogQuery) async throws -> CourseCatalogPage {
      CourseCatalogPage(courses: [], hasMore: false, nextCursor: nil)
    }

    func getCourse(id: String) async throws -> Course { throw APIError.notFound }
    func getChapter(_ key: CatalogChapterKey) async throws -> CourseChapter {
      throw APIError.notFound
    }
    func listCourseChapters(courseID: String) async throws -> [CourseChapter] { [] }
    func listChapterLessons(_ key: CatalogChapterKey) async throws -> [CourseLesson] { [] }
    func getLesson(_ key: CatalogLessonKey) async throws -> CatalogLesson {
      throw APIError.notFound
    }
    func searchCatalog(query: CatalogSearchQuery) async throws -> CatalogSearchResults {
      throw APIError.notFound
    }
  }

  /// `ZOONK_DEBUG_GALLERY=pronunciation` draws a round's sentence in each state of its grade.
  private struct DebugPronunciation: View {
    private typealias Piece = Components.Schemas.PronunciationGradedPiece

    private static let sentence = PronunciationRound.Sentence(
      audioUrl: nil, id: "debug",
      pieces: [
        .init(focus: true, text: "Mia"),
        .init(focus: false, text: " sorella dice che la "),
        .init(focus: true, text: "mia"),
        .init(focus: false, text: " casa è troppo piccola."),
      ],
      respelling: "MEE-ah", romanization: nil,
      tip: "Italian has no long “ee”: keep the i short and open.", word: "mia")

    private static let states: [(title: String, grade: PronunciationRound.Grade?)] = [
      ("Ready", nil),
      ("Right", grade(first: .correct, second: .correct)),
      ("Heard as another word", grade(first: .correct, second: .different)),
      ("Not heard", grade(first: .missed, second: .correct)),
    ]

    private static let heard = SpokenHeard(
      words: [
        .init(text: "Mia", status: .correct, heard: nil),
        .init(text: "sorella", status: .missed, heard: nil),
        .init(text: "dice", status: .correct, heard: nil),
        .init(text: "mia", status: .different, heard: "Livia"),
      ],
      wordsToPractice: [
        .init(text: "mia", audioUrl: nil, respelling: "MEE-ah", tip: nil),
        .init(text: "sorella", audioUrl: nil, respelling: "so-REL-lah", tip: nil),
      ])

    private static func grade(first: Piece.StatusPayload, second: Piece.StatusPayload)
      -> PronunciationRound.Grade
    {
      let heard = { (status: Piece.StatusPayload) in status == .different ? "Livia" : nil }

      return PronunciationRound.Grade(
        attemptId: "debug", isCorrect: first == .correct && second == .correct,
        pieces: [
          .init(heard: heard(first), status: first, text: "Mia"),
          .init(heard: nil, status: nil, text: " sorella dice che la "),
          .init(heard: heard(second), status: second, text: "mia"),
          .init(heard: nil, status: nil, text: " casa è troppo piccola."),
        ])
    }

    var body: some View {
      ScrollView {
        VStack(alignment: .leading, spacing: 40) {
          ForEach(Self.states, id: \.title) { state in
            VStack(alignment: .leading, spacing: 12) {
              Text(verbatim: state.title)
                .typeStyle(.label)
                .foregroundStyle(.mutedForeground)

              PronunciationSentenceView(
                listen: SentenceListen(
                  sentence: Self.sentence, language: "it", owner: state.title,
                  pace: .constant(.normal)),
                grade: state.grade)

              if let grade = state.grade {
                PronunciationGradeVerdict(grade: grade, word: Self.sentence.word)
              }
            }
          }

          VStack(alignment: .leading, spacing: 12) {
            Text(verbatim: "A lesson's words as heard")
              .typeStyle(.label)
              .foregroundStyle(.mutedForeground)

            LessonSpokenWordsView(heard: Self.heard, language: "it")
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .taskColumn()
      }
      .navigationTitle(Text(verbatim: "Say it again"))
      .navigationBarTitleDisplayMode(.inline)
    }
  }

  /// `ZOONK_DEBUG_GALLERY=lessonBar` opens a screen with a lesson's bar (`bottomBar`): its way back,
  /// "I don't know yet", Check and the buddy's ask, as the bar draws them at every text size.
  private struct DebugLessonBar: View {
    var body: some View {
      ScrollView {
        Text(verbatim: "Why a cloud?")
          .typeStyle(.question)
          .frame(maxWidth: .infinity, alignment: .leading)
          .taskColumn()
      }
      .bottomBar {
        StepBackButton(label: Text(verbatim: "Previous screen")) {}
        Button {
        } label: {
          Text(verbatim: "I don't know yet")
        }
        .buttonStyle(.outline.tight)
        Button {
        } label: {
          Text(verbatim: "Check")
        }
        .buttonStyle(.mainAction)
        .barMainAction()
        Button {
        } label: {
          Label {
            Text(verbatim: "Ask Pip")
          } icon: {
            Image(systemName: "bubble.left")
          }
        }
        .tutorAskIcon()
      }
      .environment(\.isTaskScreen, true)
    }
  }

  /// `ZOONK_DEBUG_GALLERY=rowStack` draws rows in a scroll's stack with hairlines between them, as
  /// a lesson's end and a challenge's topics do, outside any list.
  private struct DebugRowStack: View {
    var body: some View {
      ScrollView {
        VStack(spacing: 0) {
          ForEach(["Percentages", "Ratios and proportions", "Brazil's Republic"], id: \.self) {
            title in
            ListRow(Text(verbatim: title), description: Text(verbatim: "3 questions")) {
              KindMark(kind: .lesson)
            } trailing: {
              Text(verbatim: "12 min")
            }
            .padding(.vertical, 12)

            Divider()
          }
        }
        .padding(.horizontal, 20)
      }
    }
  }

  /// `ZOONK_DEBUG_GALLERY=lessonGate` opens the free lessons gate as a screen, and `lessonRefused`
  /// in place on a lesson's wait; the next free lesson opens 20 seconds after launch, or five days
  /// after with `lessonGateLater`.
  private struct DebugLessonGate: View {
    let opensIn: TimeInterval

    static func refusal(opensIn: TimeInterval = 20) -> LessonRunRefusal {
      .limitReached(
        tier: .free, period: .last30Days(availableAt: .now.addingTimeInterval(opensIn), total: 20))
    }

    var body: some View {
      LessonUnavailableView(refusal: Self.refusal(opensIn: opensIn)) {}
        .lonePage()
        .navigationBarTitleDisplayMode(.inline)
    }
  }

  /// `ZOONK_DEBUG_GALLERY=limits` opens the buddy's and the explanations' monthly gates, free and
  /// subscribed, as their screens draw them.
  /// Today's notices no persona reaches on demand, drawn from the shapes the API sends: missed days
  /// on an exam goal, and a goal suggested from an earlier course.
  private struct DebugTodayNotices: View {
    @State private var isOpen = false
    @State private var adjusting: AdjustPlanSheet.Section?
    @State private var answer = SuggestedGoalAnswer()

    private static func decode<Value: Decodable>(_ json: String) -> Value {
      try! JSONDecoder().decode(Value.self, from: Data(json.utf8))
    }

    private static let view = TodayView(
      allowance: nil, earlierWork: [], exam: nil, examChoice: nil, focusTest: nil,
      goal: decode(
        #"{"dateEstimated":false,"daysLeft":120,"id":"g1","kind":"exam","title":"ENEM 2027"}"#),
      insight: nil, mockFunding: nil, notice: nil,
      planChange: change, progress: nil,
      session: decode(
        #"""
        {"blocks":[],"brainPower":0,"catchUp":null,"current":true,"dayEndsAt":1793242800000,
        "emptyDay":null,"examAccess":{"includesMockExams":true},"examTomorrow":false,
        "extraTime":{"available":false,"lessons":[],"minutes":10,"reason":null},"freshStart":null,
        "fullMeal":{"bonus":50,"earned":false,"ready":false},"goalId":"g1","lessonsComing":false,
        "lessonsToPrepare":false,"localDate":"2026-11-15",
        "minutes":{"dailyGoal":45,"done":0,"left":45,"planned":45},"missions":[],
        "nextPosition":null,"pauseSuggested":false,"sessionBar":{"completed":0,"total":0},
        "state":"underway","week":{"days":[],"nextStudyDate":null},"status":"unstarted"}
        """#),
      sourceChange: nil, studiedToday: false, suggestedGoal: nil, uploadRequest: nil,
      weeklyActivities: nil)

    private static let change: TodayView.PlanChange = decode(
      #"""
      {"behind":{"canFocus":true,"coveredAfter":0.62,"coveredBefore":0.8,"currentMinutes":45,
      "measure":"exam"},"canApply":true,"canUndo":false,"effect":{"areaEnds":null,
      "areaLessons":null,"endDateAfter":null,"endDateBefore":null,"lessonsAdded":0,
      "lessonsAddedEstimated":null,"lessonsLeftOut":null,"lessonsRemoved":12,"nextMock":null,
      "phaseEnds":null,"topicsAdded":null,"topicsLeftOut":[{"area":"Natural Sciences",
      "topics":["Ecology and Evolution"]}],"unwrittenLeftOut":null,"weeklyEvents":null},
      "examDocument":"notice","lessonsSkipped":0,
      "quote":"q1","id":"c1","kind":"missedDays","officialDate":null,"operations":[],"reason":"",
      "source":"memory","status":"proposed","todaySession":null}
      """#)

    var body: some View {
      ZoonkList {
        TodayPlanChangeSection(
          view: Self.view, shown: AnsweredPlanChange(change: Self.change), next: nil,
          isOpen: $isOpen, isSaving: false, failed: false, rebuildRetry: VisitRequest(),
          answer: { _ in }, showNext: {},
          adjust: { adjusting = $0 })

        SuggestedGoalSection(
          suggestion: SuggestedGoal(courseId: nil, id: "s1", title: "Microeconomics"),
          answer: answer)
      }
      .navigationTitle(Text(verbatim: "Today's notices"))
      .navigationBarTitleDisplayMode(.inline)
      // Where Today opens the Plan editor, so a choice in the missed-days sheet shows it opens.
      .sheet(item: $adjusting) { section in
        Text(verbatim: "Plan editor at \(section)")
          .presentationDetents([.medium])
      }
    }
  }

  private struct DebugLimits: View {
    static let later = Date.now.addingTimeInterval(5 * 86_400)

    var body: some View {
      ZoonkList {
        Section {
          TutorLimitNotice(failure: .limit(.usedUp(tier: .free, availableAt: Self.later)))
        } header: {
          Text(verbatim: "Buddy's messages, free")
        }

        Section {
          TutorLimitNotice(failure: .limit(.usedUp(tier: .plus, availableAt: Self.later)))
        } header: {
          Text(verbatim: "Buddy's messages, Plus")
        }

        Section {
          LimitNotice(limit: .usedUp(tier: .free, availableAt: Self.later), kind: .explanations)
        } header: {
          Text(verbatim: "Explanations, free")
        }
      }
      .navigationTitle(Text(verbatim: "Limits"))
      .navigationBarTitleDisplayMode(.inline)
    }
  }

  /// The buddy's composer under an empty conversation, as the buddy's page draws it.
  private struct DebugComposer: View {
    @State private var conversation = TutorConversation(
      scope: .plan(goalId: "debug", conversationId: "debug"), api: DebugTutorAPI(),
      cache: AppCache(
        session: .preview(
          account: CurrentAccount(
            account: AccountAccess(
              deletion: AccountDeletionRequirements(hasAppleAccount: false), subscription: nil),
            user: AccountUser(
              email: "debug@zoonk.test", id: "debug", image: nil, name: "Debug",
              username: "debug")))))

    var body: some View {
      ZoonkList {
        Text(verbatim: "Black holes bend light around them.")
          .typeStyle(.reading)
      }
      .safeAreaBar(edge: .bottom) {
        TutorComposerBar(
          conversation: conversation, canTalk: true, buddyName: "Zu", suggestions: [],
          placeholder: Text(verbatim: "Ask about your plan…"))
      }
      .task { await conversation.thread.load() }
      .navigationTitle(Text(verbatim: "Composer"))
      .navigationBarTitleDisplayMode(.inline)
    }
  }

  private struct DebugTutorAPI: TutorAPIClient {
    func thread(_ scope: TutorScope, cursor: String?, token: String) async throws
      -> TutorThreadPage
    {
      TutorThreadPage(turns: [], hasMore: false, nextCursor: nil)
    }

    func ask(
      _ scope: TutorScope, question: String, suggestion: String?, requestId: String, token: String
    ) async throws -> TutorAskedQuestion {
      throw TutorFailure.failed
    }

    func answer(questionId: String, token: String) -> AsyncThrowingStream<TutorAnswerEvent, Error> {
      AsyncThrowingStream { $0.finish(throwing: TutorFailure.failed) }
    }

    func question(id: String, token: String) async throws -> TutorTurn {
      throw APIError.notFound
    }

    func decidePlanChange(
      goalId: String, changeId: String, decision: PlanChangeDecision, quote: PlanChangeQuote?,
      token: String
    ) async throws -> Components.Schemas.PlanChange {
      throw APIError.unavailable
    }

    func undoMemoryChanges(_ changes: [TutorMemoryChange], token: String) async throws -> Bool {
      throw APIError.unavailable
    }
  }

  /// `ZOONK_DEBUG_GALLERY=lessonWait` (or `lessonUnwritten`, `lessonFailed`, `lessonSetAside`) opens
  /// a lesson's wait as the player shows it, with a run's first minute already reported.
  private struct DebugLessonWait: View {
    let writing: LessonPlayerStore.LessonWriting
    let kind: LessonWaitWords

    /// `lessonWait`, `lessonUnwritten`, `lessonFailed`, `lessonSetAside`, or `challenge` in place of
    /// `lesson` for a challenge's words.
    static func writing(_ section: String) -> LessonPlayerStore.LessonWriting? {
      switch section.replacing(/^(lesson|challenge)/, with: "") {
      case "Wait": .writing
      case "Unwritten": .notStarted
      case "Failed": .failed
      case "SetAside": .setAside
      case "Refused": .refused(DebugLessonGate.refusal())
      default: nil
      }
    }

    /// `reported` of the lesson's events: planning started, planning finished, writing started.
    static func sample(reported: Int, kind: LessonWaitWords = .lesson) -> GenerationWait {
      let now = Date.now
      let noun = kind == .challenge ? "Challenge" : "Lesson"
      let events = [
        GenerationEvent(at: now.addingTimeInterval(-60), status: "started", step: "plan\(noun)"),
        GenerationEvent(at: now.addingTimeInterval(-8), status: "completed", step: "plan\(noun)"),
        GenerationEvent(at: now.addingTimeInterval(-7), status: "started", step: "write\(noun)"),
      ]
      var wait = GenerationWait(kind: kind == .challenge ? .challenge : .lesson).started

      for event in events.prefix(reported) {
        wait.apply(event, receivedAt: event.at ?? now)
      }

      return wait
    }

    private let outline = LessonOutline(
      id: "debug", title: "Porcentagem e descontos",
      description:
        "Quanto você paga de verdade numa promoção, e o desconto real por trás do “leve 3, pague 2”.",
      estimatedMinutes: 5)

    var body: some View {
      LessonWaitingView(
        outline: outline, kind: kind, writing: writing,
        progress: Self.sample(reported: writing == .failed ? 3 : 1, kind: kind),
        alternative: .ReadyAlternativeReview(.init(dueSkills: 1, kind: .review))
      ) {}
      .lonePage()
      .navigationTitle(outline.title)
      .navigationBarTitleDisplayMode(.inline)
      .taskClose {
        Button {
        } label: {
          Label {
            Text(verbatim: "Close lesson")
          } icon: {
            Image(systemName: "xmark")
          }
        }
      }
    }
  }

  private struct Meters: View {
    var body: some View {
      VStack(alignment: .leading, spacing: 12) {
        Meter(value: 0.36)
        Meter(value: 0.7, fill: .brain)
        HStack(spacing: 24) {
          BrainPowerReward(points: 50, earned: false)
          BrainPowerReward(points: 50, earned: true)
        }
        Meter(value: 40, total: 100, fill: .energy)
        MeterParts(parts: [
          .init(fill: .color(.success)), .init(weight: 2, fill: .current),
          .init(weight: 3, fill: .track), .init(fill: .color(LearnKind.review.color)),
          .init(weight: 4, fill: .color(LearnKind.conversation.color)),
        ])
        DaySegments(segments: [
          .done, .done, .current, .ahead, .ahead, .ahead,
        ])
        TaskSegments(
          segments: [.right, .wrong, .read, .current, .ahead, .ahead],
          label: Text(verbatim: "Lesson progress"))

        BigQuantity("38 min left")

        LessonReadouts(correct: 1, answered: 1, brainPower: 12)
        LessonReadouts(correct: 3, answered: 4, brainPower: 30)
        LessonReadouts(correct: 7, answered: 10, brainPower: 120, studied: "4 min studied")

        HStack(spacing: 12) {
          GoalRing(share: 1, size: 26) {
            Image(systemName: "checkmark").foregroundStyle(.success)
          }
          GoalRing(share: 0.4, track: .today, size: 26) {}
          GoalRing(share: 0, track: .missed, size: 26) {}
          GoalRing(share: 0, track: .rest, size: 26) {}
        }
      }
      .padding(.vertical, 8)
    }
  }

  private struct Marks: View {
    var body: some View {
      HStack(spacing: 16) {
        StatusMark(status: .done)
        StatusMark(status: .next)
        StatusMark(status: .skipped)
        StatusMark(status: .skippedBlock)
        StatusMark(status: .todo)
        KindMark(kind: .lesson)
        KindMark(kind: .review)
        KindMark(kind: .mock)
        KindMark(kind: .conversation)
        KindMark(kind: .mindMap)
      }

      HStack(spacing: 6) {
        ForEach(ProgressBelt.allCases, id: \.self) { belt in
          RoundedRectangle(cornerRadius: 3, style: .continuous)
            .fill(belt.color)
            .overlay(RoundedRectangle(cornerRadius: 3, style: .continuous).strokeBorder(.border))
            .frame(height: 14)
        }
      }
    }
  }

  /// A lesson's code block, a question's option that is code and inline code, with long lines that
  /// wrap on a phone, and the same block as a wider screen draws it, scrolling sideways.
  private struct Code: View {
    private static let program = """
      async function abrir() {
        try {
          return await Promise.reject('offline');
        } catch (e) {
          return 'cópia';
        } finally {
          console.log('fechado'); // sempre roda
        }
      }

      abrir().then(console.log);
      console.log('tela');
      """

    var body: some View {
      VStack(alignment: .leading, spacing: 12) {
        LessonTextBlocks(
          "O console mostra `Promise.resolve('comprovante').then(console.log); console.log('fim');` e depois `fim`.\n\n```javascript\n\(Self.program)\n```"
        )
        .typeStyle(.lessonText)

        AnswerOption(
          marker: 1,
          text: LessonRichText.typeset(
            "```java\nclass Exportador extends Servico {\n  Exportador() { Compactador c = new Compactador(); }\n}\n```"
          ), action: {})

        CodeBlock(code: Self.program, language: "javascript")
          .environment(\.horizontalSizeClass, .regular)
      }
      .padding(.vertical, 8)
    }
  }

  private struct Options: View {
    var body: some View {
      VStack(spacing: 10) {
        AnswerOption(
          marker: 1, text: RichInline(text: AttributedString("An option at rest")), action: {})
        AnswerOption(
          marker: 2, isPicked: true, text: RichInline(text: AttributedString("The learner's pick")),
          action: {})
        AnswerOption(
          marker: 3, result: .right, isLocked: true,
          text: RichInline(text: AttributedString("Checked right")), action: {})
        AnswerOption(
          marker: 4, isPicked: true, result: .wrong, isLocked: true,
          text: RichInline(text: AttributedString("Checked wrong")), action: {})
        AnswerOption(
          marker: 5, isPicked: true, isGuessed: true,
          text: RichInline(text: AttributedString("A guess, picked")), action: {})
        AnswerOption(
          marker: 6, isPicked: true, result: .guess, isLocked: true,
          text: RichInline(text: AttributedString("A guess, checked")), action: {})
        AnswerOption(
          marker: 7, picks: .several,
          text: RichInline(text: AttributedString("One of several at rest")), action: {})
        AnswerOption(
          marker: 8, picks: .several, isPicked: true,
          text: RichInline(text: AttributedString("One of several, picked")), action: {})

        // Pictures that never came, so each is described; the long one keeps clear of its marks.
        LessonOptionList(
          options: [
            LessonOption(id: "A red apple", text: "A red apple", pictureAlt: "A red apple"),
            LessonOption(
              id: "A green pear", text: "A green pear",
              pictureAlt:
                "A green pear cut in half on a wooden board, beside a small knife and a folded napkin"
            ),
          ],
          selectedId: "A green pear", isChecked: false, isLocked: false, select: { _ in })

        LessonOptionList(
          options: [
            LessonOption(
              id: "A red apple", text: "A red apple", isCorrect: true, pictureAlt: "A red apple"),
            LessonOption(
              id: "A green pear", text: "A green pear", isCorrect: false,
              pictureAlt: "A green pear"),
          ],
          selectedId: "A green pear", isChecked: true, isLocked: true, select: { _ in })
      }
      .padding(.vertical, 8)
    }
  }

  /// Main's `AnswerPair`, as the mistakes notebook and a mock's review show it, then a checkpoint's
  /// answers as its review shows them.
  private struct ShownAnswers: View {
    var body: some View {
      VStack(spacing: 10) {
        MistakeAnswerRow(text: "What the learner answered", isRight: false, isLiteral: true)
        MistakeAnswerRow(text: "The right answer", isRight: true, isLiteral: true)
      }
      .padding(.vertical, 8)

      ChoiceItemView(
        options: ["The right one they missed", "Their wrong pick", "Another option"],
        select: .one,
        result: PracticeItemResult(answer: .choice(1), correctAnswer: .choice(0), isCorrect: false),
        isLocked: true, draft: .constant(nil), isReview: true
      )
      .padding(.vertical, 8)
    }
  }

  /// Main's card rows, as its plan's Focus sheet draws them: a link, then a check list.
  private struct CardRows: View {
    var body: some View {
      Button {
      } label: {
        ListRow(Text(verbatim: "Focus test"), description: Text(verbatim: "See your result")) {
          Image(systemName: "scope")
        }
        .disclosureChevron()
      }
      .buttonStyle(CardRowStyle())
      .cardRowInList()

      ChoiceRow(picks: .several, isPicked: true, isCard: true) {
      } words: {
        ChoiceWords(title: Text(verbatim: "Natural sciences"))
      }
      ChoiceRow(picks: .several, isPicked: false, isCard: true) {
      } words: {
        ChoiceWords(
          title: Text(verbatim: "Languages"), detail: Text(verbatim: "Includes English"))
      }
    }
  }

  /// Main's `ChoiceList`, or its `CheckList`, with the first choice picked.
  private struct Choices: View {
    var picks: ChoiceMark.Kind = .one

    var body: some View {
      ChoiceRow(Text(verbatim: "Biology"), picks: picks, isPicked: true) {}
      ChoiceRow(
        Text(verbatim: "Law"), detail: Text(verbatim: "With a line about it"), picks: picks,
        isPicked: false
      ) {}
      ChoiceRow(Text(verbatim: "Health sciences"), picks: picks, isPicked: false) {}
    }
  }

  /// A phone's question bars (`BarLines`) in English and in German, whose "I don't know yet" is
  /// longer than its Continue: a practice question's, then a lesson's with its way back.
  private struct QuestionBar: View {
    private let rows: [(dontKnow: String, main: String)] = [
      ("I don't know yet", "Check"), ("Ich weiß es noch nicht", "Weiter"),
    ]

    var body: some View {
      ForEach(rows, id: \.dontKnow) { row in
        PracticeActionRow {
          QuestionDontKnowButton(
            title: LocalizedStringResource(stringLiteral: row.dontKnow), action: {})
          PracticeMainButton(title: LocalizedStringResource(stringLiteral: row.main), action: {})
          ask
        }
        .padding(.vertical, 8)
      }

      ForEach(rows, id: \.main) { row in
        BarLines(spacing: 8) {
          StepBackButton(label: Text(verbatim: "Previous screen")) {}
          Button(row.dontKnow) {}
            .buttonStyle(.outline.tight)
          Button(row.main) {}
            .buttonStyle(.mainAction)
            .barMainAction()
          ask
        }
        .buttonSizing(.flexible)
        .controlSize(.large)
        .environment(\.mainActionFillsRow, true)
        .padding(.vertical, 8)
      }
    }

    private var ask: some View {
      Button {
      } label: {
        Label {
          Text(verbatim: "Ask Pip")
        } icon: {
          Image(systemName: "bubble.left")
        }
      }
      .tutorAskIcon()
    }
  }

  private struct MatchCards: View {
    private let cards: [(MatchEntryState, String)] = [
      (.idle, "At rest"), (.selected, "Picked first"), (.wrong(0), "Didn't go together"),
      (.missed, "Solved, missed first"), (.right, "A pair kept"),
      (.done(3), "Kept earlier, pair 3"),
      (.paired(2), "In pair 2, unchecked"),
      (.idle, "A longer card whose words wrap onto a second line"),
    ]

    var body: some View {
      MatchBoard(leftCount: 4, rightCount: 4) { card in
        let (state, text) = cards[card.side == .left ? card.index : 4 + card.index]
        MatchEntry(state: state, action: {}) {
          Text(verbatim: text)
        }
      }
      .padding(.vertical, 8)
    }
  }
#endif
