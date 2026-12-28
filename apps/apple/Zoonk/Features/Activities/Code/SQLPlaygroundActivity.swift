import SwiftUI

extension ActivityRenderer {
  static let sqlPlayground = ActivityRenderer(
    template: "sqlPlayground", panel: false, personalHints: true, continuesAfterCheck: true,
    endsWithResult: true, grade: SQLPlaygroundFields.grade,
    explain: { (checked: ActivityChecked, fields: SQLPlaygroundFields) in
      checked.isCorrect
        ? nil
        : AnyView(
          SQLPlaygroundExplain(
            fields: fields, result: try? checked.answer?.decode(as: SQLResult.self)))
    },
    canvas: { context, fields in
      SQLPlaygroundCanvas(context: context, fields: fields)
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

  /// The words this query takes, then the tables' and columns' names: a phone types them in one
  /// press.
  var snippets: [SnippetKey] {
    let query =
      " \(solution.uppercased().split(whereSeparator: \.isWhitespace).joined(separator: " ")) "
    let words =
      ["SELECT", "FROM"]
      + ["WHERE", "AND", "OR", "ORDER BY", "DESC", "GROUP BY", "COUNT(*)"].filter {
        query.contains(" \($0)")
      }
    let all = (words + tables.flatMap { [$0.name] + $0.columns.map(\.name) }).map {
      SnippetKey(label: $0, before: $0 + " ")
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

/// Tables to ask, a query to write, and what the database answers: the right rows are the answer.
/// Only watched (`preview`), the query is written already and runs in front of the learner.
private struct SQLPlaygroundCanvas: View {
  let context: ActivityCanvasContext
  let fields: SQLPlaygroundFields

  @Environment(ActivityWork.self) private var work: ActivityWork?
  @Environment(CodeHints.self) private var hints: CodeHints?
  @State private var runner = CodeSQLRunner()
  @ActivityState private var source: EditorSource
  @State private var selection: TextSelection?
  @FocusState private var isEditorFocused: Bool
  @ActivityState private var queryRun: SQLRun?
  @State private var activeRun: UUID?
  @State private var runs = 0
  @ActivityState("editorRun") private var editorRun = EditorRun()
  @State private var runtime = CodeRuntimeStatus.loading
  @State private var runtimeAttempt = 0
  /// A quick query ends before its wait would flash where its result goes.
  @State private var showsPhase = false

  init(context: ActivityCanvasContext, fields: SQLPlaygroundFields) {
    self.context = context
    self.fields = fields
    let saved = try? context.answer?.decode(as: SQLResult.self)
    _source = ActivityState(
      wrappedValue: EditorSource(
        context.phase == .explore || context.preview ? fields.solution : saved?.query ?? ""),
      "query")
    let seen = SQLResult(columns: fields.expected.columns, rows: fields.expected.rows)
    _queryRun = ActivityState(
      wrappedValue: (context.shown?.isDone == true ? seen : saved).map(SQLRun.done), "queryRun")
  }

  private var isChecked: Bool { context.phase.isChecked }
  private var revealed: Bool { isChecked && context.answer?.kind == "revealed" }

  private var query: String {
    get { source.text }
    nonmutating set {
      let next = EditorSource(newValue)
      guard source != next else { return }
      hints?.change()
      source = next
      editorRun.edit(next.text)
      context.setAnswer(nil)
    }
  }

  private var isBlank: Bool {
    query.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
  }

  /// A changed query takes the last answer off the screen, so nothing there is out of date.
  private var shown: SQLRun? { editorRun.isStale || activeRun != nil ? nil : queryRun }

  private var result: SQLResult? {
    if case .done(let result) = shown { result } else { nil }
  }

  private var said: ToolInBar.Said? {
    guard context.phase == .answering, !context.preview, let shown, shown != .unavailable,
      result.map(fields.expected.matches) != true
    else { return nil }
    var said =
      errorLine.map { ToolInBar.Said(line: $0) } ?? ToolInBar.Said(text: context.lastHint)
    said.attempt = runs
    return said
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if context.preview {
        canvas
      } else {
        canvas.activityPanel()

        SandboxHints(context: context, running: activeRun != nil) {
          CodeHintRequest.sql(query: query, run: shown)
        }
      }
    }
    .toolAction(context.phase == .answering && !context.preview ? action : nil, press: press)
    .toolShown(context, action: action, isOver: result != nil, press: press)
    .toolSaid(said)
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
    .onChange(of: isChecked) {
      activeRun = nil
    }
    .onDisappear {
      activeRun = nil
      runner.close()
    }
  }

  private var action: ToolInBar.Action {
    .run(
      isBusy: activeRun != nil, isDisabled: isBlank && runtime != .failed,
      retries: runtime == .failed)
  }

  private func press() {
    if runtime == .failed { runtimeAttempt += 1 } else { runQuery() }
  }

  private var canvas: some View {
    VStack(alignment: .leading, spacing: 12) {
      SQLTables(tables: fields.tables)

      // An answer saved before queries were kept has only its rows to show.
      if !isChecked || revealed || !query.isEmpty { editor }

      if context.phase == .explore {
        SandboxRunButton(
          hasRun: queryRun != nil, isRunning: activeRun != nil, retries: runtime == .failed,
          run: runQuery, retry: { runtimeAttempt += 1 })
      }

      if revealed {
        ExpectedSQLResult(expected: fields.expected, result: nil)
      } else {
        outcome
      }
    }
  }

  /// What came back from the database, or what kept it from answering.
  @ViewBuilder
  private var outcome: some View {
    if let statusLine {
      Text(verbatim: statusLine)
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }

    if let result {
      resultView(result)
    }

    if runtime == .failed {
      RunProblem.runtimeFailed("SQLite")
    }

    if context.phase == .explore || context.preview, let errorLine {
      RunFailure(errorLine, tone: .error)
    }
  }

  private var editor: some View {
    VStack(alignment: .leading, spacing: 8) {
      // A checked query stays as it was run, in the same field, as main's does, so nothing moves.
      LabeledTextField(
        text: Binding(
          get: { revealed ? fields.solution : query },
          set: { if isWritten { query = $0 } }),
        selection: $selection, prompt: Text(verbatim: "SELECT … FROM …"), axis: .vertical
      ) { Text("Query", tableName: "ActivitiesCode") }
      .codeColors(revealed ? fields.solution : query, language: "sql")
      .lineLimit(1...)
      .typeStyle(.code)
      .textFieldStyle(.plain)
      .focused($isEditorFocused)
      .fieldBorder(isFocused: isEditorFocused)
      .textInputAutocapitalization(.never)
      .autocorrectionDisabled()
      .keyboardType(.asciiCapable)
      .disabled(!isWritten)

      if !context.preview {
        CodeSnippetBar(
          snippets: fields.snippets,
          label: Text("SQL words, tables and columns", tableName: "ActivitiesCode"),
          isEnabled: !isChecked
        ) { snippet in
          snippet.insert(into: &query, selection: &selection)
        }
      }
    }
    .staysOverKeyboard(isFocused: isEditorFocused)
  }

  /// The learner writes it, here and now.
  private var isWritten: Bool { !isChecked && !context.preview }

  private var statusLine: String? {
    guard showsPhase, activeRun != nil else {
      return nil
    }

    return CodeRunPhase.onDevice(runtime).line
  }

  /// After a try, the rows that shouldn't have come back are marked, and what's missing is left
  /// unsaid.
  private func resultView(_ result: SQLResult) -> some View {
    let extra =
      context.phase == .answering && !context.preview
      ? fields.expected.difference(from: result)?.extra : nil

    return VStack(alignment: .leading, spacing: 6) {
      // Main's `ActivityCanvasLabel`.
      Text(verbatim: resultLine(result))
        .typeStyle(.meta.weight(.medium))
        .foregroundStyle(.mutedForeground)

      if !result.columns.isEmpty {
        SQLRowsTable(
          caption: Text("Your result", tableName: "ActivitiesCode"),
          columns: result.columns, rows: result.rows,
          marks: extra.map { indices in
            result.rows.indices.map { indices.contains($0) ? .extra : .plain }
          })
      }
    }
  }

  private var errorLine: AttributedString? {
    guard let shown else {
      return nil
    }

    switch shown {
    case .done, .unavailable:
      return nil
    case .error(let message):
      return QueryError.line(message)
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

  private func runQuery() {
    guard !isChecked, activeRun == nil, !isBlank else {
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
      runs += 1
      editorRun.show(ran: sql, current: query)

      guard case .done(var rows) = run else {
        queryRun = run
        // A worker a timeout ended reloads sql.js on the next run, which can fail offline.
        if run == .unavailable {
          runtime = .failed
        } else {
          missed(error: true)
        }
        return
      }

      rows.query = sql.utf16.count <= CodeSQLRunner.maxCellLength ? sql : nil
      queryRun = .done(rows)

      guard !editorRun.isStale, context.phase == .answering, !context.preview else { return }
      if fields.expected.matches(rows), let answer = ActivityAnswer.rows(rows) {
        context.complete(answer)
      } else {
        missed(error: false)
      }
    }
  }

  private func missed(error: Bool) {
    guard context.phase == .answering, !context.preview else { return }
    work?.progress(0, failed: true)
    hints?.progress.finish(error: error, matches: [])
  }
}

/// Why a query didn't run, in the learner's language when it's a mistake a beginner makes, and in
/// SQLite's own words when it isn't.
enum QueryError {
  static func line(_ message: String) -> AttributedString {
    if message == "incomplete input" {
      return AttributedString(
        localized: "The query isn’t finished yet.", table: "ActivitiesCode", locale: .appLanguage)
    }
    if let name = message.firstMatch(of: /^no such column: (.+)$/)?.output.1 {
      return AttributedString(
        localized: "The query can’t find a column called \(String(name)). Check its name and FROM.",
        table: "ActivitiesCode", locale: .appLanguage)
    }
    if let name = message.firstMatch(of: /^no such table: (.+)$/)?.output.1 {
      return AttributedString(
        localized: "There’s no table called \(String(name)).", table: "ActivitiesCode",
        locale: .appLanguage)
    }
    if let word = message.firstMatch(of: /^near "([^"]+)": syntax error$/)?.output.1 {
      return AttributedString(
        localized: "The query stops making sense at \(String(word)).", table: "ActivitiesCode",
        locale: .appLanguage)
    }
    return RunFailure.code(message)
  }
}

/// Tables narrow enough to share a row do, so the query under them starts on a phone's screen.
private struct SQLTables: View {
  private static let gap: CGFloat = 8

  let tables: [SQLPlaygroundFields.Table]

  @State private var width: CGFloat = 0
  /// The room each one's words need.
  @State private var needed: [Int: CGFloat] = [:]

  /// What's left of the row for each one once they all have their room, nil when they don't fit.
  private var spare: CGFloat? {
    guard tables.count > 1, needed.count == tables.count else { return nil }
    let left = width - needed.values.reduce(0, +) - Self.gap * CGFloat(tables.count - 1)
    return left < 0 ? nil : left / CGFloat(tables.count)
  }

  var body: some View {
    let spare = spare
    let layout =
      spare == nil
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
      : AnyLayout(HStackLayout(alignment: .top, spacing: Self.gap))

    layout {
      ForEach(Array(tables.enumerated()), id: \.element.name) { index, table in
        SQLTableViewer(table: table)
          .frame(width: spare.map { $0 + (needed[index] ?? 0) })
      }
    }
    .environment(\.sqlCells, spare != nil ? .inRow : tables.count > 1 ? .tight : .roomy)
    .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
    .background {
      if tables.count > 1 { measured }
    }
  }

  private var measured: some View {
    ZStack {
      ForEach(Array(tables.enumerated()), id: \.element.name) { index, table in
        VStack(alignment: .leading, spacing: 0) {
          SQLTableViewer.name(of: table).padding(.horizontal, 14)
          SQLRowsTable(
            caption: Text(verbatim: table.name), columns: table.columns.map(\.name),
            rows: table.rows
          ).grid
        }
        .fixedSize()
        .onGeometryChange(for: CGFloat.self, of: \.size.width) { needed[index] = $0.rounded(.up) }
      }
    }
    .environment(\.sqlCells, .tight)
    .hidden()
    .accessibilityHidden(true)
  }
}

/// The room around a table's words. Several tables take less, for the query under them.
private struct SQLCells {
  static let roomy = Self(inset: 12, row: 8, header: 6)
  static let tight = Self(inset: 10, row: 4, header: 4)
  /// Beside another table they all have their room, so nothing scrolls.
  static let inRow = Self(inset: 10, row: 4, header: 4, fits: true)

  let inset, row, header: CGFloat
  var fits = false
}

extension EnvironmentValues {
  @Entry fileprivate var sqlCells = SQLCells.roomy
}

/// A table the learner asks things of. A long one folds, so the query stays on the screen.
private struct SQLTableViewer: View {
  let table: SQLPlaygroundFields.Table

  @ActivityState private var isExpanded: Bool

  init(table: SQLPlaygroundFields.Table) {
    self.table = table
    _isExpanded = ActivityState(wrappedValue: false, "isExpanded-\(table.name)")
  }

  private var isLong: Bool { table.rows.count > 6 }

  static func name(of table: SQLPlaygroundFields.Table) -> some View {
    Text(verbatim: table.name)
      .typeStyle(.body.weight(.semibold).monospaced())
      .foregroundStyle(Color(.foreground))
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if isLong {
        DisclosureGroup(isExpanded: $isExpanded) {
          EmptyView()
        } label: {
          HStack(alignment: .firstTextBaseline, spacing: 8) {
            Self.name(of: table)

            // Open, the table's own header names the columns.
            if !isExpanded {
              Text(verbatim: table.columns.map(\.name).joined(separator: ", "))
                .typeStyle(.data)
                .foregroundStyle(.mutedForeground)
                .lineLimit(1)
            }

            Spacer(minLength: 0)
          }
          .padding(.leading, 14)
          .padding(.vertical, 8)
          .frame(minHeight: 44)
          .contentShape(.rect)
        }
        .tint(.mutedForeground)
        .padding(.trailing, 14)
      } else {
        Self.name(of: table)
          .padding(.horizontal, 14)
          .padding(.vertical, 8)
      }

      if isExpanded || !isLong {
        SQLRowsTable(
          caption: Text("Table \(table.name)", tableName: "ActivitiesCode"),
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

  @Environment(\.sqlCells) private var cells

  var body: some View {
    let table = Group {
      if cells.fits {
        grid.frame(maxWidth: .infinity, alignment: .leading)
      } else {
        HorizontalScroll(keyboardScroll: true) { grid }
      }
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

  fileprivate var grid: some View {
    let digits = columns.indices.map(columnDigits)
    return Grid(alignment: .leading, horizontalSpacing: 0, verticalSpacing: 0) {
      GridRow {
        ForEach(Array(columns.enumerated()), id: \.offset) { index, column in
          SQLCellLayout {
            Text(verbatim: column).typeStyle(.data).foregroundStyle(.mutedForeground)
          }
          .padding(.horizontal, cells.inset)
          .padding(.vertical, cells.header)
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
            .padding(.horizontal, cells.inset)
            .padding(.vertical, cells.row)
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

  @State private var runner = CodeSQLRunner()
  @State private var verifiedSolution: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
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
