import SwiftUI

extension ActivityRenderer {
  static let sqlPlayground = ActivityRenderer(
    template: "sqlPlayground", personalHints: true,
    grade: SQLPlaygroundFields.grade,
    explain: { (checked: ActivityChecked, fields: SQLPlaygroundFields) in
      AnyView(
        SQLPlaygroundExplain(
          fields: fields, result: try? checked.answer?.decode(as: SQLResult.self),
          isCorrect: checked.isCorrect))
    },
    canvas: { context, fields in
      if context.preview {
        ForEach(fields.tables, id: \.name) { table in SQLTableViewer(table: table) }
      } else {
        SQLPlaygroundCanvas(context: context, fields: fields)
      }
    }
  )
}

struct SQLPlaygroundFields: Decodable, Sendable {
  struct Expected: Decodable, Sendable {
    let columns: [String]
    let orderMatters: Bool
    let rows: [[JSONValue]]

    /// Core's `gradeRows`: the same columns in any order, whatever their case, and the same rows,
    /// in order when order matters.
    func matches(_ result: SQLResult) -> Bool {
      guard let difference = difference(from: result) else { return false }
      return difference.extra.isEmpty && difference.missing.isEmpty
        && (!orderMatters
          || Self.byName(result.columns, result.rows).rows == Self.byName(columns, rows).rows)
    }

    func difference(from result: SQLResult) -> (extra: IndexSet, missing: IndexSet)? {
      let actual = Self.byName(result.columns, result.rows)
      let target = Self.byName(columns, rows)
      guard actual.names == target.names else { return nil }

      var missing = IndexSet(target.rows.indices)
      var extra = IndexSet()
      for (index, row) in actual.rows.enumerated() {
        if let match = missing.first(where: { target.rows[$0] == row }) {
          missing.remove(match)
        } else {
          extra.insert(index)
        }
      }
      return (extra, missing)
    }

    /// Core's `columnsByName`: columns that share a heading keep the order they came in.
    private static func byName(
      _ columns: [String], _ rows: [[JSONValue]]
    ) -> (names: [String], rows: [[JSONValue]]) {
      let sorted = columns.map { $0.lowercased() }.enumerated()
        .sorted { ($0.element, $0.offset) < ($1.element, $1.offset) }
      return (
        sorted.map(\.element),
        rows.map { row in
          sorted.map { row.indices.contains($0.offset) ? row[$0.offset] : .null }
        }
      )
    }
  }

  struct Table: Decodable, Sendable {
    struct Column: Decodable, Sendable {
      enum Kind: String, Decodable, Sendable {
        case integer, real, text
      }

      let name: String
      let type: Kind
    }

    let columns: [Column]
    let name: String
    let rows: [[JSONValue]]
  }

  struct Mistake: Decodable, Sendable {
    let feedback: String
    let mistake: String
  }

  let expected: Expected
  let mistakes: [Mistake]
  let solution: String
  let tables: [Table]

  static func grade(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
    guard answer.kind == "rows", let fields = try? content.fields(as: Self.self),
      let result = try? answer.decode(as: SQLResult.self)
    else {
      return false
    }

    return fields.expected.matches(result)
  }

  /// Mirrors main's `sqlSnippets`. Keywords and tables add a space after themselves.
  var snippets: [SnippetKey] {
    let all =
      ["SELECT", "FROM", "WHERE", "AND", "OR", "ORDER BY", "DESC", "GROUP BY", "COUNT(*)"].map {
        SnippetKey(label: $0, before: $0 + " ")
      }
      + tables.flatMap {
        [SnippetKey(label: $0.name, before: $0.name + " ")]
          + $0.columns.map { SnippetKey(label: $0.name, before: $0.name) }
      }
    return all.enumerated().filter { index, snippet in
      all.firstIndex { $0.label == snippet.label } == index
    }.map(\.element)
  }
}

extension ActivityAnswer {
  static func rows(_ result: SQLResult) -> ActivityAnswer? {
    try? ActivityAnswer(encoding: result)
  }
}

/// The rows of the last run are the answer.
private struct SQLPlaygroundCanvas: View {
  let context: ActivityCanvasContext
  let fields: SQLPlaygroundFields

  @Environment(ActivityWork.self) private var work: ActivityWork?
  @Environment(CodeHints.self) private var hints: CodeHints?
  @ActivityState("toggled") private var toggled = false
  @State private var runner = CodeSQLRunner()
  @State private var opensToAnswer = true
  @ActivityState private var source: EditorSource
  @State private var selection: TextSelection?
  @FocusState private var isEditorFocused: Bool
  @ActivityState private var queryRun: SQLRun?
  @State private var activeRun: UUID?
  @ActivityState("editorRun") private var editorRun = EditorRun()
  @State private var runtime = CodeRuntimeStatus.loading
  @State private var runtimeAttempt = 0
  /// A quick query ends before its wait would flash where its result goes.
  @State private var showsPhase = false

  init(context: ActivityCanvasContext, fields: SQLPlaygroundFields) {
    self.context = context
    self.fields = fields
    if context.phase.isChecked { _opensToAnswer = State(initialValue: false) }
    let saved = try? context.answer?.decode(as: SQLResult.self)
    _source = ActivityState(
      wrappedValue: EditorSource(context.phase == .explore ? fields.solution : saved?.query ?? ""),
      "query")
    _queryRun = ActivityState(
      wrappedValue: saved.map(SQLRun.done), "queryRun")
  }

  private var revealed: Bool { context.phase.isChecked && context.answer?.kind == "revealed" }
  private var offersSolution: Bool {
    context.phase == .checked(isCorrect: false) && (hints != nil || revealed)
  }
  private var showsSolution: Bool { offersSolution && (revealed != toggled) }

  private var query: String {
    get { source.text }
    nonmutating set {
      let next = EditorSource(newValue)
      guard source != next else { return }
      hints?.change()
      source = next
      editorRun.edit(next.text)
      settle()
    }
  }

  private var isStale: Bool { editorRun.isStale }

  private var result: SQLResult? {
    if case .done(let result) = queryRun { result } else { nil }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      ForEach(fields.tables, id: \.name) { table in
        SQLTableViewer(table: table)
      }

      if opensToAnswer || !query.isEmpty || revealed { editor }

      if showsSolution {
        if let result {
          ExpectedSQLResult(expected: fields.expected, result: revealed ? nil : result)
        }
      } else {
        if runtime == .failed {
          RunProblem.runtimeFailed(Self.runtimeName)
        } else if let statusLine, result == nil {
          Text(verbatim: statusLine)
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.mutedForeground)
        } else if let errorLine, statusLine == nil {
          RunFailure(errorLine, tone: .error)
        }

        if let result {
          resultView(result)
        }
      }
      SandboxHints(context: context, running: activeRun != nil) {
        CodeHintRequest.sql(query: query, run: isStale ? nil : queryRun)
      }
    }
    .announcesStatus(errorLine.map { String($0.characters) })
    .announcesStatus(result.map(resultLine))
    .announcesStatus(statusLine)
    .task(id: activeRun) {
      showsPhase = false

      guard activeRun != nil, (try? await Task.sleep(for: CodeRunPhase.shownAfter)) != nil else {
        return
      }

      showsPhase = true
    }
    .task(id: runtimeAttempt) {
      runtime = .loading
      runtime = await runner.warmUp() ? .ready : .failed
    }
    // A run still going at Check ends unseen, so the answer keeps the result it was graded on.
    .onChange(of: context.phase.isChecked) {
      activeRun = nil
    }
    .onDisappear {
      activeRun = nil
      runner.close()
    }
  }

  private var editor: some View {
    VStack(alignment: .leading, spacing: 8) {
      editorLabel
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      // A checked query stays as it was run, in the same field, as main's does, so nothing moves.
      LabeledTextField(
        text: Binding(
          get: { showsSolution ? fields.solution : query },
          set: { if !context.phase.isChecked { query = $0 } }),
        selection: $selection, prompt: Text(verbatim: "SELECT"), axis: .vertical
      ) { editorLabel }
      .codeColors(showsSolution ? fields.solution : query, language: "sql")
      .lineLimit(1...)
      .typeStyle(.code)
      .textFieldStyle(.plain)
      .focused($isEditorFocused)
      .fieldBorder(isFocused: isEditorFocused)
      .textInputAutocapitalization(.never)
      .autocorrectionDisabled()
      .keyboardType(.asciiCapable)
      .disabled(context.phase.isChecked)

      CodeSnippetBar(
        snippets: fields.snippets,
        label: Text(
          "SQL words, tables and columns", tableName: "ActivitiesCode"),
        isEnabled: !context.phase.isChecked
      ) { snippet in
        snippet.insert(into: &query, selection: &selection)
      }

      runBar
    }
  }

  private var runBar: some View {
    let toggle = Binding<Bool>(get: { showsSolution }, set: { toggled = revealed != $0 })
    let startOver: (() -> Void)? = !query.isEmpty || queryRun != nil ? { reset() } : nil
    return CodeRunBar(
      status: runtime, hasRun: queryRun != nil,
      isExploring: context.phase == .explore, isRunning: activeRun != nil,
      canRun: !context.phase.isChecked
        && !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
      run: runQuery, retry: { runtimeAttempt += 1 },
      reset: startOver, checked: context.phase.isChecked,
      showsWorkingCode: hints != nil || revealed ? toggle : nil,
      offersWorkingCode: offersSolution)
  }

  private static let runtimeName = "SQLite"

  private var statusLine: String? {
    guard showsPhase, activeRun != nil else {
      return nil
    }

    return CodeRunPhase.onDevice(runtime).line
  }

  private var editorLabel: Text {
    Text("Query", tableName: "ActivitiesCode")
  }

  @ViewBuilder
  private func resultView(_ result: SQLResult) -> some View {
    let extra =
      context.phase.isChecked && !revealed ? fields.expected.difference(from: result)?.extra : nil

    VStack(alignment: .leading, spacing: 6) {
      // Main's `ActivityCanvasLabel`, as the query's own label.
      Text(verbatim: statusLine ?? resultLine(result))
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      if !result.columns.isEmpty {
        SQLRowsTable(
          caption: Text(
            "Your result", tableName: "ActivitiesCode"),
          columns: result.columns, rows: result.rows,
          marks: extra.map { indices in
            result.rows.indices.map { indices.contains($0) ? .extra : .plain }
          })
      }
    }
    .opacity(isStale ? 0.6 : 1)

    if isStale {
      ActivityCaption(
        Text(
          "You changed the query. Run it again to see the new result.", tableName: "ActivitiesCode")
      )
    }
  }

  private var errorLine: AttributedString? {
    guard let queryRun, !isStale else {
      return nil
    }

    switch queryRun {
    case .done, .unavailable:
      return nil
    case .error(let message):
      return RunFailure.code(message)
    case .timeout:
      return AttributedString(
        localized:
          "The query took more than \(CodeSQLRunner.timeLimitSeconds) seconds and was stopped.",
        table: "ActivitiesCode", locale: .appLanguage, comment: "A SQL query ran out of time")
    case .tooWide:
      return AttributedString(
        localized: "Select fewer columns or give them shorter names.", table: "ActivitiesCode")
    case .tooManyRows:
      return AttributedString(
        localized: "The query returned too many rows. Is a join missing its condition?",
        table: "ActivitiesCode"
      )
    }
  }

  private func resultLine(_ result: SQLResult) -> String {
    if result.columns.isEmpty {
      return String(
        localized: "The query ran but didn’t return a table. Use SELECT to get rows.",
        table: "ActivitiesCode")
    }

    if result.rows.isEmpty {
      return String(
        localized: "Your result has no rows", table: "ActivitiesCode",
        comment: "A query returned no rows")
    }

    return String(
      localized: "Your result: \(result.rows.count) rows", table: "ActivitiesCode",
      locale: .appLanguage, comment: "How many rows a query returned")
  }

  private func reset() {
    hints?.change()
    source = EditorSource("")
    selection = nil
    queryRun = nil
    editorRun = EditorRun()
    context.setAnswer(nil)
  }

  private func runQuery() {
    guard !context.phase.isChecked, activeRun == nil,
      !query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    else {
      return
    }

    let id = UUID()
    let sql = query
    hints?.rerun()
    activeRun = id
    // As on main, where Run takes focus from the query, the keyboard goes so the rows show.
    isEditorFocused = false

    Task {
      let run = await runner.run(query: sql, tables: fields.tables)

      guard activeRun == id else {
        return
      }

      activeRun = nil
      if case .done(var rows) = run {
        rows.query = sql.utf16.count <= CodeSQLRunner.maxCellLength ? sql : nil
        queryRun = .done(rows)
      } else {
        queryRun = run
      }
      editorRun.show(ran: sql, current: query)
      if !isStale, result.map(fields.expected.matches) != true, run != .unavailable {
        work?.progress(0, failed: true)
      }
      hints?.progress.finish(error: result == nil, matches: [])
      // A worker a timeout ended reloads sql.js on the next run, which can fail offline.
      if run == .unavailable {
        runtime = .failed
      }
      settle()
    }
  }

  private func settle() {
    context.setAnswer(isStale ? nil : result.flatMap { .rows($0) })
  }
}

private struct SQLTableViewer: View {
  let table: SQLPlaygroundFields.Table

  @ActivityState private var isExpanded: Bool

  init(table: SQLPlaygroundFields.Table) {
    self.table = table
    _isExpanded = ActivityState(wrappedValue: table.rows.count <= 6, "isExpanded-\(table.name)")
  }

  private var rowCount: Text {
    Text(
      "\(table.rows.count) rows", tableName: "ActivitiesCode",
      comment: "How many rows a SQL table has")
  }

  var body: some View {
    VStack(spacing: 0) {
      DisclosureGroup(isExpanded: $isExpanded) {
        EmptyView()
      } label: {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          Image(systemName: "tablecells")
            .foregroundStyle(.mutedForeground)

          Text(verbatim: table.name)
            .typeStyle(.body.weight(.semibold).monospaced())
            .foregroundStyle(Color(.foreground))

          if !isExpanded {
            Text(verbatim: table.columns.map(\.name).joined(separator: ", "))
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
              .lineLimit(1)
          }

          Spacer(minLength: 0)

          rowCount
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 8)
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .accessibilityLabel(
        Text(
          "\(Text(verbatim: table.name)), \(rowCount)", tableName: "ActivitiesCode",
          comment: "VoiceOver: a SQL table's name, then how many rows it has")
      )
      .tint(.mutedForeground)
      .padding(.trailing, 14)
      if isExpanded {
        SQLRowsTable(
          caption: Text(
            "Table \(table.name)", tableName: "ActivitiesCode"),
          columns: table.columns.map(\.name), rows: table.rows, isEmbedded: true)
      }
    }
    .activityBox()
    .clipShape(.rect(cornerRadius: Radius.xl))
  }
}

private struct SQLRowsTable: View {
  enum Mark {
    case plain, extra, missing
  }

  let caption: Text
  let columns: [String]
  let rows: [[JSONValue]]
  var marks: [Mark]?
  var isEmbedded = false

  var body: some View {
    let table = HorizontalScroll(keyboardScroll: true) {
      grid
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(caption)

    if isEmbedded {
      table
    } else {
      table
        .activityBox()
        .clipShape(.rect(cornerRadius: Radius.xl))
    }
  }

  private var grid: some View {
    let digits = columns.indices.map(columnDigits)
    return Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(Array(columns.enumerated()), id: \.offset) { index, column in
          SQLCellLayout {
            Text(verbatim: column).typeStyle(.data).foregroundStyle(.mutedForeground)
          }
          .padding(.horizontal, 12)
          .padding(.vertical, 6)
          .gridColumnAlignment(digits[index] != nil ? .trailing : .leading)
        }
      }
      .anchorPreference(key: SQLRowBounds.self, value: .bounds) { [-1: [$0]] }
      .accessibilityHidden(true)

      ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
        let mark = mark(at: index)

        RowDivider()

        GridRow {
          ForEach(Array(row.enumerated()), id: \.offset) { column, value in
            SQLCellLayout {
              SQLCell(value: value, digits: digits.indices.contains(column) ? digits[column] : nil)
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
          }
        }
        .anchorPreference(key: SQLRowBounds.self, value: .bounds) { [index: [$0]] }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(rowLabel(row, mark: mark))
      }
    }
    .typeStyle(.body)
    // GridRow distributes backgrounds to intrinsic cells, leaving gaps across wider tracks.
    .backgroundPreferenceValue(SQLRowBounds.self) { rows in
      GeometryReader { geometry in
        ForEach(rows.keys.sorted(), id: \.self) { row in
          let bounds = (rows[row] ?? []).reduce(CGRect.null) { $0.union(geometry[$1]) }
          Rectangle()
            .fill(row == -1 ? Color.muted : markColor(mark(at: row)))
            .frame(height: bounds.height)
            .offset(y: bounds.minY)
        }
      }
    }
  }

  private func mark(at index: Int) -> Mark {
    marks.flatMap { $0.indices.contains(index) ? $0[index] : nil } ?? .plain
  }

  private func columnDigits(_ index: Int) -> Int? {
    var digits: Int?
    for row in rows where row.indices.contains(index) && row[index] != .null {
      guard case .number(let value) = row[index] else { return nil }
      let plain = value.formatted(
        .number.locale(Locale(identifier: "en_US_POSIX")).grouping(.never).precision(
          .fractionLength(0...SQLCell.precision(value))
        ).rounded(rule: ActivityNumberFormat.halfUp))
      let fraction = plain.split(separator: ".").dropFirst().first
      digits = max(digits ?? 0, fraction?.count ?? 0)
    }
    return digits
  }

  private func markColor(_ mark: Mark) -> Color {
    switch mark {
    case .plain: .clear
    case .extra: Color.destructive.opacity(0.1)
    case .missing: Color.success.opacity(0.1)
    }
  }

  private func rowLabel(_ row: [JSONValue], mark: Mark) -> Text {
    let cells = zip(columns, row).map { "\($0): \(SQLCell.text($1))" }.joined(separator: ", ")

    switch mark {
    case .plain:
      return Text(verbatim: cells)
    case .extra:
      return Text(
        "\(cells), not expected", tableName: "ActivitiesCode",
        comment: "VoiceOver: a result row the answer shouldn't have")
    case .missing:
      return Text(
        "\(cells), missing from your result", tableName: "ActivitiesCode",
        comment: "VoiceOver: an expected row the learner's result doesn't have")
    }
  }
}

private struct SQLCellLayout: Layout {
  private let limit = ProposedViewSize(width: 480, height: nil)

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    subviews.first?.sizeThatFits(limit) ?? .zero
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(at: bounds.origin, anchor: .topLeading, proposal: limit)
  }
}

private struct SQLRowBounds: PreferenceKey {
  static var defaultValue: [Int: [Anchor<CGRect>]] { [:] }

  static func reduce(
    value: inout [Int: [Anchor<CGRect>]], nextValue: () -> [Int: [Anchor<CGRect>]]
  ) {
    value.merge(nextValue()) { $0 + $1 }
  }
}

/// A cell as a query result prints it: numbers without grouping, NULL in SQL's own word.
private struct SQLCell: View {
  let value: JSONValue

  let digits: Int?

  static func precision(_ value: Double) -> Int {
    max(3, ActivityNumberFormat.fractionDigits(value))
  }

  static func text(_ value: JSONValue, digits: Int? = nil) -> String {
    switch value {
    case .number(let number):
      number.formatted(
        .number.locale(.appLanguage).precision(
          .fractionLength((digits ?? 0)...(digits ?? precision(number)))
        )
        .rounded(rule: ActivityNumberFormat.halfUp)
        .grouping(.never))
    case .string(let text): text
    default: "NULL"
    }
  }

  var body: some View {
    if value == .null {
      Text(verbatim: "NULL")
        .italic()
        .foregroundStyle(.mutedForeground)
    } else {
      Text(verbatim: Self.text(value, digits: digits))
        .monospacedDigit()
    }
  }
}

private struct ExpectedSQLResult: View {
  let expected: SQLPlaygroundFields.Expected
  let result: SQLResult?
  var body: some View {
    let missing = result.flatMap { expected.difference(from: $0)?.missing }
    VStack(alignment: .leading, spacing: 6) {
      Group {
        if expected.orderMatters {
          Text(
            "Expected result, in this order", tableName: "ActivitiesCode")
        } else {
          Text(
            "Expected result", tableName: "ActivitiesCode")
        }
      }
      .typeStyle(.body.weight(.medium))
      .foregroundStyle(.mutedForeground)

      SQLRowsTable(
        caption: Text(
          "Expected result", tableName: "ActivitiesCode"),
        columns: expected.columns, rows: expected.rows,
        marks: missing.map { indices in
          expected.rows.indices.map { indices.contains($0) ? .missing : .plain }
        })
    }

  }
}

private struct SQLPlaygroundExplain: View {
  let fields: SQLPlaygroundFields
  let result: SQLResult?
  let isCorrect: Bool

  @State private var runner = CodeSQLRunner()
  @State private var verifiedSolution: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if !isCorrect {
        ExpectedSQLResult(expected: fields.expected, result: result)

        if !fields.mistakes.isEmpty {
          ActivityExplainLines {
            ForEach(fields.mistakes, id: \.mistake) { mistake in
              ActivityExplainLine {
                LessonRichText(mistake.mistake)
              } note: {
                LessonRichText(mistake.feedback)
              }
            }
          }
        }
      }

      if let verifiedSolution {
        VStack(alignment: .leading, spacing: 6) {
          Text(
            "A query that works", tableName: "ActivitiesCode"
          )
          .typeStyle(.body.weight(.medium))
          .foregroundStyle(.mutedForeground)

          GroupBox {
            CodeListing(code: verifiedSolution, language: "sql")
          }
        }
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    // Shown only once code has run it and it passes the check, so a solution the writer got wrong
    // is never shown as one that works.
    .task {
      let solution = fields.solution
      let run = await runner.run(query: solution, tables: fields.tables)
      if case .done(let result) = run, fields.expected.matches(result) {
        verifiedSolution = solution
      }
    }
    .onDisappear { runner.close() }
  }
}
