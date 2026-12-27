package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.ParagraphIntrinsics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.feature.activities.ActivityHintRow
import com.zoonk.android.feature.activities.ActivityPhase
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.ActivityResultMark
import com.zoonk.android.feature.activities.BarAction
import com.zoonk.android.feature.activities.BarResult
import com.zoonk.android.feature.activities.LocalShowsHand
import com.zoonk.android.feature.activities.PracticeProgress
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.ToolResult
import com.zoonk.android.feature.activities.rememberMissSound
import com.zoonk.android.feature.activities.rememberWorkText
import com.zoonk.android.feature.player.drawing.ToolHand
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.FeedbackTone
import com.zoonk.android.ui.components.KeepTypedWords
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.arrowKeyScroll
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.launch
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPatternTesterValue as PatternTesterContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaValue as FormulaFieldsValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsRegexValue as RegexFieldsValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsFormula as FormulaFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsRegex as RegexFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsRegexHintsInner as PatternHint

val patternTesterRenderer =
    ActivityRenderer(
        practice =
            PracticeTool(solution = { content ->
                when (val fields = (content as PatternTesterContent).value.fields) {
                    is FormulaFieldsValue -> patternAnswer(fields.value.solution)
                    is RegexFieldsValue -> patternAnswer(fields.value.solution)
                    else -> null
                }
            }),
        canvas = { PatternTesterActivity(it) },
        explain = ActivityExplain({ !it.isCorrect }) { PatternTesterExplain(it) },
    )

@Composable
private fun regexSnippets() =
    listOf(
        CodeSnippet("^", stringResource(R.string.activities_code_snippet_start), "^"),
        CodeSnippet("$", stringResource(R.string.activities_code_snippet_end), "$"),
        CodeSnippet("\\d", stringResource(R.string.activities_code_snippet_digit), "\\d"),
        CodeSnippet("\\w", stringResource(R.string.activities_code_snippet_word), "\\w"),
        CodeSnippet("\\s", stringResource(R.string.activities_code_snippet_space), "\\s"),
        CodeSnippet(".", stringResource(R.string.activities_code_snippet_any), "."),
        CodeSnippet("[ ]", stringResource(R.string.activities_code_snippet_one_of), "[", "]"),
        CodeSnippet("{ }", stringResource(R.string.activities_code_snippet_repeat), "{", "}"),
        CodeSnippet("( )", stringResource(R.string.activities_code_snippet_group), "(", ")"),
        CodeSnippet("?", stringResource(R.string.activities_code_snippet_optional), "?"),
        CodeSnippet("+", stringResource(R.string.activities_code_snippet_one_or_more), "+"),
        CodeSnippet("*", stringResource(R.string.activities_code_snippet_zero_or_more), "*"),
        CodeSnippet("|", stringResource(R.string.activities_code_snippet_or), "|"),
    )

@Composable
private fun formulaSnippets(names: List<String>) =
    names.map { CodeSnippet(it, it, it) } +
        listOf(
            CodeSnippet("+", stringResource(R.string.activities_code_snippet_plus), "+"),
            CodeSnippet("−", stringResource(R.string.activities_code_snippet_minus), "-"),
            CodeSnippet("×", stringResource(R.string.activities_code_snippet_times), "*"),
            CodeSnippet("÷", stringResource(R.string.activities_code_snippet_divided_by), "/"),
            CodeSnippet("^", stringResource(R.string.activities_code_snippet_power), "^"),
            CodeSnippet("( )", stringResource(R.string.activities_code_snippet_parentheses), "(", ")"),
        )

private fun formulaPlaceholder(
    names: List<String>,
    spreadsheet: Boolean,
): String {
    val first = names.firstOrNull() ?: "x"
    val second = names.getOrNull(1)
    if (spreadsheet) return "=$first*${second ?: "2"}"
    val doubled = if (first.length == 1) "2$first" else "2 × $first"
    return "$doubled + ${second ?: "1"}"
}

/** What the pattern did with the examples when it was tested, which stands only while it's still the pattern in the field. */
private data class Tested(
    val pattern: String,
    val regex: RegexTest? = null,
    val formula: List<FormulaResult>? = null,
    val reading: FormulaReading? = null,
) {
    /** The device couldn't try it, which says nothing about the pattern. */
    val couldNotRun: Boolean get() = regex == RegexTest.Unavailable

    val isRight: Boolean
        get() =
            when (regex) {
                null -> formula?.all(FormulaResult::passes) == true
                is RegexTest.Tested -> (regex.shouldMatch + regex.shouldNotMatch).all(SampleResult::passes)
                else -> false
            }
}

/**
 * Main's pattern tester: a pattern or a formula to write, tested when the learner asks. Each example then shows what it did with
 * it. In an explanation it's already written, and what they change is tested as they go.
 */
@Composable
private fun PatternTesterActivity(props: ActivityProps) {
    val fields = (props.content as PatternTesterContent).value.fields
    val regex = (fields as? RegexFieldsValue)?.value
    val formula = (fields as? FormulaFieldsValue)?.value
    val solution = regex?.solution ?: formula?.solution.orEmpty()
    val names = formulaInputNames(formula?.examples.orEmpty())
    val spreadsheet = ActivityExpression.isSpreadsheetFormula(names)
    val isAnswering = props.phase == ActivityPhase.Answering
    val sandbox = LocalCodeSandbox.current
    if (regex != null) rememberSandboxRuntime(sandbox, SandboxLanguage.JavaScript)
    val scope = rememberCoroutineScope()
    val focus = remember { FocusRequester() }
    val value = rememberWorkText("pattern", if (props.isExploring) solution else props.answer.pattern.orEmpty())
    val pattern = value.text.toString()
    var tested by remember { mutableStateOf<Tested?>(null) }
    var isTesting by remember { mutableStateOf(false) }
    val shown = tested?.takeIf { it.pattern == pattern }

    suspend fun test(written: String): Tested =
        if (regex != null) {
            Tested(written, regex = sandbox.testRegex(written, regex.shouldMatch, regex.shouldNotMatch))
        } else {
            val reading = readFormula(written, names)
            val results = formula?.takeIf { reading == FormulaReading.Readable }?.let { testFormula(written, it.examples, it.tolerance) }
            Tested(written, formula = results, reading = reading)
        }

    // What's already written shows what it does: an explanation's pattern, or a checked one.
    LaunchedEffect(pattern, isAnswering) { if (!isAnswering && pattern.isNotEmpty()) tested = test(pattern) }

    val missSound by rememberUpdatedState(rememberMissSound())

    fun testNow() {
        if (props.isLocked || isTesting || pattern.jsTrim().isEmpty()) return
        isTesting = true
        scope.launch {
            val next = test(pattern)
            isTesting = false
            // What they've written since is another pattern, which nobody tested.
            if (value.text.toString() != pattern) return@launch
            tested = next
            when {
                next.isRight -> props.onComplete(patternAnswer(pattern))
                !next.couldNotRun -> missSound()
            }
        }
    }
    val miss = shown?.takeIf { isAnswering && !it.isRight && !it.couldNotRun }
    PracticeProgress(0, failed = miss != null)

    ActivityCanvas(description = patternDescription(regex != null, spreadsheet), gap = 16.dp) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Box {
                PatternField(
                    value,
                    label =
                        stringResource(
                            if (regex !=
                                null
                            ) {
                                R.string.activities_code_your_pattern
                            } else {
                                R.string.activities_code_your_formula
                            },
                        ),
                    readOnly = props.isLocked || props.isChecked,
                    focus = focus,
                    placeholder = if (formula == null) null else formulaPlaceholder(names, spreadsheet),
                    onSubmit = { testNow() },
                )
                if (LocalShowsHand.current) ToolHand(Modifier.align(Alignment.CenterEnd).offset(x = HAND_FROM_END))
            }
            // The symbols this pattern takes: the rest of a palette would only be more to read.
            SnippetBar(
                snippets = (if (formula != null) formulaSnippets(names) else regexSnippets()).filter { it.before in solution },
                label = stringResource(R.string.activities_code_symbols),
                isDone = props.isChecked,
                onInsert = { snippet ->
                    value.insertSnippet(snippet)
                    focus.requestFocus()
                },
            )
        }
        regex?.let { RegexExamples(it, shown?.regex as? RegexTest.Tested) }
        formula?.let { FormulaExamples(it, names, shown?.formula) }
    }
    if (isAnswering) {
        BarResult(
            when {
                miss != null -> ToolResult(line = AnnotatedString(missText(miss, formula, names)))
                shown?.couldNotRun == true -> ToolResult(stringResource(R.string.catalog_load_more_failed), tone = FeedbackTone.Neutral)
                else -> null
            },
        )
        BarAction(
            stringResource(R.string.activities_code_test_it),
            { testNow() },
            plays = true,
            busy = isTesting,
            enabled = pattern.jsTrim().isNotEmpty(),
        )
    }
}

private val HAND_FROM_END = (-56).dp

@Composable
private fun patternDescription(
    isRegex: Boolean,
    spreadsheet: Boolean,
): String =
    stringResource(
        when {
            isRegex -> R.string.activities_code_regex_alternative
            spreadsheet -> R.string.activities_code_spreadsheet_alternative
            else -> R.string.activities_code_formula_alternative
        },
    )

private const val SHOWN_START = 12

private fun asCode(text: String): String = "`${text.replace('`', '\'')}`"

/** What to look at next, on the first example the pattern got wrong. [names] are the ones the task has. */
@Composable
private fun missText(
    miss: Tested,
    formula: FormulaFields?,
    names: List<String>,
): String {
    val locale = currentLocale()
    val samples = miss.regex as? RegexTest.Tested
    val unmatched = samples?.shouldMatch?.firstOrNull { !it.passes }
    val matched = samples?.shouldNotMatch?.firstOrNull { !it.passes }
    val at = miss.formula?.indexOfFirst { !it.passes } ?: -1
    val reading = miss.reading

    return when {
        miss.regex == RegexTest.Unsafe -> {
            stringResource(R.string.activities_code_repeating_group)
        }

        unmatched != null -> {
            stringResource(R.string.activities_code_stayed_out, asCode(unmatched.sample))
        }

        matched != null -> {
            stringResource(R.string.activities_code_got_in, asCode(matched.sample))
        }

        formula != null && miss.formula != null && at >= 0 -> {
            val example = formula.examples[at]
            val inputs = example.inputs.joinToString(", ") { asCode("${it.name} = ${formatAmount(it.`value`, locale)}") }
            val given = miss.formula[at].value?.let { formatAmount(it, locale) } ?: "—"
            stringResource(R.string.activities_code_should_give_not, inputs, formatAmount(example.output, locale), given)
        }

        reading == FormulaReading.OpenBracket -> {
            stringResource(R.string.activities_code_formula_open_bracket)
        }

        reading is FormulaReading.UnknownName -> {
            stringResource(R.string.activities_code_formula_unknown_name, reading.name, formatList(names, locale))
        }

        reading is FormulaReading.Unreadable && reading.readUpTo.isEmpty() -> {
            stringResource(R.string.activities_code_formula_unreadable)
        }

        reading is FormulaReading.Unreadable -> {
            val start = reading.readUpTo
            stringResource(
                R.string.activities_code_formula_stopped_at,
                if (start.length > SHOWN_START) "…${start.takeLast(SHOWN_START)}" else start,
            )
        }

        else -> {
            stringResource(R.string.activities_code_pattern_unfinished)
        }
    }
}

/** Every hint and a pattern or formula that passes, for an answer that still fails an example. */
@Composable
private fun PatternTesterExplain(checked: ActivityChecked) {
    val fields = (checked.content as PatternTesterContent).value.fields
    val regex = (fields as? RegexFieldsValue)?.value
    val formula = (fields as? FormulaFieldsValue)?.value
    val hints = regex?.hints ?: formula?.hints.orEmpty()
    val spreadsheet = ActivityExpression.isSpreadsheetFormula(formulaInputNames(formula?.examples.orEmpty()))
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)

    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (hints.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                hints.forEach { HintLine(it, literalNumbers = regex != null) }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            ActivityCanvasLabel(
                stringResource(
                    if (regex !=
                        null
                    ) {
                        R.string.activities_code_pattern_that_works
                    } else {
                        R.string.activities_code_formula_that_works
                    },
                ),
            )
            Text(
                if (regex != null) "/${regex.solution}/" else shownFormula(formula?.solution.orEmpty(), spreadsheet),
                Modifier
                    .clip(shape)
                    .background(colors.surface)
                    .border(1.dp, colors.outlineVariant, shape)
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                style = MaterialTheme.zoonkType.code,
            )
        }
    }
}

@Composable
private fun PatternField(
    value: TextFieldState,
    label: String,
    readOnly: Boolean,
    focus: FocusRequester,
    placeholder: String?,
    onSubmit: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val style = MaterialTheme.zoonkType.code.copy(color = colors.onSurface)
    var focused by remember { mutableStateOf(false) }

    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .codeField(colors, focused && !readOnly)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        KeepTypedWords(codeKeyboard) {
            BasicTextField(
                state = value,
                modifier =
                    Modifier
                        .weight(1f)
                        .focusRequester(focus)
                        .onFocusChanged { focused = it.isFocused }
                        .semantics { contentDescription = label },
                readOnly = readOnly,
                textStyle = style,
                keyboardOptions = codeKeyboard.copy(imeAction = ImeAction.Go),
                onKeyboardAction = { onSubmit() },
                lineLimits = TextFieldLineLimits.SingleLine,
                cursorBrush = SolidColor(colors.primary),
                decorator = { field ->
                    Box {
                        if (placeholder != null && value.text.isEmpty()) {
                            Text(placeholder, color = colors.onSurfaceVariant, style = style, maxLines = 1, softWrap = false)
                        }
                        field()
                    }
                },
            )
        }
    }
}

/** Texts that go in and texts that stay out, side by side wherever both columns can hold theirs. */
@Composable
private fun RegexExamples(
    fields: RegexFields,
    tested: RegexTest.Tested?,
) {
    val summary =
        tested?.let {
            val all = it.shouldMatch + it.shouldNotMatch
            val passing = all.count(SampleResult::passes)
            pluralStringResource(R.plurals.activities_code_examples_pass, passing, passing, all.size)
        }
    val getIn = stringResource(R.string.activities_code_these_get_in)
    val stayOut = stringResource(R.string.activities_code_these_stay_out)
    val stacks = LocalDensity.current.fontScale > STACKS_FROM
    val examples: @Composable (Modifier) -> Unit = { modifier ->
        SampleList(getIn, fields.shouldMatch, tested?.shouldMatch, shouldMatch = true, modifier)
        SampleList(stayOut, fields.shouldNotMatch, tested?.shouldNotMatch, shouldMatch = false, modifier)
    }

    // The pass total is announced while focus stays in the field.
    val spoken =
        Modifier.fillMaxWidth().semantics {
            summary?.let {
                liveRegion = LiveRegionMode.Polite
                stateDescription = it
            }
        }
    if (stacks) {
        Column(spoken, verticalArrangement = Arrangement.spacedBy(16.dp)) { examples(Modifier.fillMaxWidth()) }
    } else {
        Row(spoken, horizontalArrangement = Arrangement.spacedBy(12.dp)) { examples(Modifier.weight(1f)) }
    }
}

private const val STACKS_FROM = 1.4f

@Composable
private fun SampleList(
    label: String,
    samples: List<String>,
    results: List<SampleResult>?,
    shouldMatch: Boolean,
    modifier: Modifier,
) {
    Column(modifier.semantics { contentDescription = label }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        samples.forEachIndexed { index, sample -> SampleRow(sample, results?.getOrNull(index), shouldMatch) }
    }
}

@Composable
private fun SampleRow(
    sample: String,
    result: SampleResult?,
    shouldMatch: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val words = if (shouldMatch) colors.onTertiaryContainer else colors.error
    val tint = if (shouldMatch) colors.tertiary else MaterialTheme.zoonk.destructive
    // Main's tested row: the right answer's line and tint when it passes, the wrong one's when it fails.
    val tone = answerTone(picked = false, result = result?.let { if (it.passes) AnswerResult.Right else AnswerResult.Wrong })
    val status =
        result?.let {
            stringResource(if (it.match == null) R.string.activities_code_sample_doesnt_match else R.string.activities_code_sample_matches)
        }
    val match = result?.match?.takeIf { it.end > it.start }
    val marked =
        buildAnnotatedString {
            if (match == null) {
                append(sample)
            } else {
                append(sample.substring(0, match.start))
                withStyle(SpanStyle(color = words, background = tint.copy(alpha = SOFT_ALPHA))) {
                    append(sample.substring(match.start, match.end))
                }
                append(sample.substring(match.end))
            }
        }

    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 40.dp)
            .clip(shape)
            .background(colors.surface)
            .then(
                if (result == null) {
                    Modifier.border(1.dp, colors.outlineVariant, shape)
                } else {
                    Modifier.background(tone.container).border(tone.border, shape)
                },
            ).semantics(mergeDescendants = true) { status?.let { stateDescription = it } }
            .padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(marked, Modifier.weight(1f), style = MaterialTheme.zoonkType.code)
        // The mark's room is there from the start, so a test moves nothing.
        Box(Modifier.size(16.dp)) {
            result?.let { ActivityResultMark(if (it.passes) AnswerResult.Right else AnswerResult.Wrong) }
        }
    }
}

@Composable
private fun FormulaExamples(
    fields: FormulaFields,
    names: List<String>,
    results: List<FormulaResult>?,
) {
    val colors = MaterialTheme.colorScheme
    val locale = currentLocale()
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val caption = stringResource(R.string.activities_code_formula_examples)
    val header = MaterialTheme.typography.labelMedium
    val inputHeader = header.copy(fontFamily = GeistMono)
    val number = MaterialTheme.typography.bodyMedium
    val expectedNumber = number.copy(fontWeight = FontWeight.Medium)
    val expectedHeader = stringResource(R.string.activities_code_should_give)
    val resultHeader = stringResource(R.string.activities_code_your_result)
    val inputValues = fields.examples.map { example -> example.inputs.map { formatAmount(it.`value`, locale) } }
    val expectedValues = fields.examples.map { formatAmount(it.output, locale) }
    val resultValues = results?.map { it.value?.let { value -> formatAmount(value, locale) } ?: "—" }
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    val fontResolver = LocalFontFamilyResolver.current
    val scroll = rememberScrollState()
    var focused by remember { mutableStateOf(false) }

    BoxWithConstraints(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(colors.surface)
            .border(1.dp, colors.outlineVariant, shape)
            .focusRing(focused, shape)
            .semantics { contentDescription = caption },
    ) {
        val inputWidths =
            names.mapIndexed { index, name ->
                val valueWidth = inputValues.maxOfOrNull { measurer.measure(it.getOrElse(index) { "" }, number).size.width } ?: 0
                maxOf(measurer.measure(name, inputHeader).size.width, valueWidth)
            }
        val inputs = inputWidths.map { with(density) { it.toDp() } }
        val padding = 12.dp
        val labelRoom = (maxWidth - inputs.fold(0.dp) { total, width -> total + width } - padding * (inputs.size + 2) * 2) / 2

        fun labelWidth(label: String) =
            with(density) {
                val sizes =
                    ParagraphIntrinsics(
                        label,
                        header,
                        annotations = emptyList(),
                        density = density,
                        fontFamilyResolver = fontResolver,
                        placeholders = emptyList(),
                        softWrap = true,
                        defaultLocaleList = LocaleList(locale.toLanguageTag()),
                    )
                labelRoom.coerceIn(sizes.minIntrinsicWidth.toDp(), sizes.maxIntrinsicWidth.toDp())
            }
        val expectedNumberWidth = expectedValues.maxOfOrNull { measurer.measure(it, expectedNumber).size.width } ?: 0
        val resultNumberWidth = (expectedValues + resultValues.orEmpty()).maxOfOrNull { measurer.measure(it, number).size.width } ?: 0
        val expectedWidth = maxOf(labelWidth(expectedHeader), with(density) { expectedNumberWidth.toDp() })
        val resultWidth = maxOf(labelWidth(resultHeader), with(density) { resultNumberWidth.toDp() } + 22.dp)
        val widths = inputs + expectedWidth + resultWidth
        val minimumWidth = widths.fold(0.dp) { total, width -> total + width + padding * 2 }
        val tableWidth = maxOf(minimumWidth, maxWidth)
        val extra = (tableWidth - minimumWidth) / widths.size
        val cells = widths.map { Modifier.width(it + padding * 2 + extra).padding(horizontal = padding, vertical = 10.dp) }

        Column(Modifier.fadingHorizontalScroll(scroll).arrowKeyScroll(scroll) { focused = it }) {
            Row(Modifier.background(tableHeaderColor())) {
                val muted = colors.onSurfaceVariant
                names.forEachIndexed { index, name -> Text(name, cells[index], color = muted, style = inputHeader) }
                Text(expectedHeader, cells[names.size], color = muted, textAlign = TextAlign.End, style = header)
                Text(resultHeader, cells.last(), color = muted, textAlign = TextAlign.End, style = header)
            }
            fields.examples.forEachIndexed { index, _ ->
                val result = results?.getOrNull(index)
                HorizontalDivider(Modifier.width(tableWidth), color = colors.outlineVariant)
                Row(
                    Modifier
                        .background(
                            if (result?.passes ==
                                false
                            ) {
                                MaterialTheme.zoonk.destructive.copy(alpha = SOFT_ALPHA)
                            } else {
                                colors.surface
                            },
                        ).semantics(mergeDescendants = true) {},
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    names.indices.forEach { column ->
                        Text(inputValues[index].getOrElse(column) { "" }, cells[column], style = number)
                    }
                    Text(expectedValues[index], cells[names.size], textAlign = TextAlign.End, style = expectedNumber)
                    Row(
                        cells.last(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.End),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (result != null && resultValues != null) {
                            Text(resultValues[index], style = number)
                            val verdict =
                                if (result.passes) R.string.activities_code_sample_matches else R.string.activities_code_sample_doesnt_match
                            Icon(
                                painterResource(if (result.passes) R.drawable.ic_check else R.drawable.ic_close),
                                contentDescription = stringResource(verdict),
                                modifier = Modifier.size(16.dp),
                                tint = if (result.passes) colors.onTertiaryContainer else colors.error,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HintLine(
    hint: PatternHint,
    literalNumbers: Boolean,
) {
    ActivityHintRow(
        "**${stringResource(R.string.activities_code_hint_mistake, hint.mistake)}** ${hint.hint}",
        literalNumbers = literalNumbers,
    )
}
