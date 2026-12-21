package com.zoonk.android.feature.activities.code

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.FirstBaseline
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFontFamilyResolver
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.ParagraphIntrinsics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityCanvas
import com.zoonk.android.feature.activities.ActivityCanvasLabel
import com.zoonk.android.feature.activities.ActivityChecked
import com.zoonk.android.feature.activities.ActivityExplain
import com.zoonk.android.feature.activities.ActivityExpression
import com.zoonk.android.feature.activities.ActivityHintRow
import com.zoonk.android.feature.activities.ActivityProps
import com.zoonk.android.feature.activities.ActivityRenderer
import com.zoonk.android.feature.activities.PracticeProgress
import com.zoonk.android.feature.activities.PracticeTool
import com.zoonk.android.feature.activities.rememberWork
import com.zoonk.android.feature.activities.rememberWorkText
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.KeepTypedWords
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.components.arrowKeyScroll
import com.zoonk.android.ui.components.fadingHorizontalScroll
import com.zoonk.android.ui.components.focusRing
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatAmount
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PlayableLibraryStepActivityContent.PlayableLibraryStepActivityContentPatternTesterValue as PatternTesterContent
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsFormulaValue as FormulaFieldsValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFields.PlayableLibraryStepActivityContentPatternTesterFieldsRegexValue as RegexFieldsValue
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsFormula as FormulaFields
import com.zoonk.api.models.PlayableLibraryStepActivityContentPatternTesterFieldsRegex as RegexFields
import com.zoonk.api.models.TutorActivityPatternTesterFieldsRegexHintsInner as PatternHint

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
        badge = { null },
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

@Composable
private fun PatternTesterActivity(props: ActivityProps) {
    val content = (props.content as PatternTesterContent).value
    val fields = content.fields
    val regex = (fields as? RegexFieldsValue)?.value
    val formula = (fields as? FormulaFieldsValue)?.value
    val names = formulaInputNames(formula?.examples.orEmpty())
    if (props.preview) {
        if (regex != null) RegexExamples(regex, null)
        if (formula != null) FormulaExamples(formula, names, null)
        return
    }
    val spreadsheet = ActivityExpression.isSpreadsheetFormula(names)
    val onAnswerChange by rememberUpdatedState(props.onAnswerChange)
    val focus = remember { FocusRequester() }
    val value =
        rememberWorkText(
            "pattern",
            if (props.isExploring) regex?.solution ?: formula?.solution.orEmpty() else props.answer.pattern.orEmpty(),
        )
    val pattern = value.text.toString()
    val isEmpty = pattern.jsTrim().isEmpty()
    val reading = remember(formula, pattern) { if (formula == null || isEmpty) null else readFormula(pattern, names) }
    val formulaResults =
        remember(formula, pattern, reading) {
            if (formula != null && reading == FormulaReading.Readable) testFormula(pattern, formula.examples, formula.tolerance) else null
        }
    val canAnswer = !props.isExploring && !props.isChecked && !props.isLocked
    val regexResults =
        if (regex == null) {
            null
        } else {
            regexResults(regex, pattern) { tested ->
                if (canAnswer && pattern == value.text.toString() && !isEmpty) {
                    val ready = tested is RegexTest.Tested || tested == RegexTest.Unavailable
                    onAnswerChange(if (ready) patternAnswer(pattern) else null)
                }
            }
        }
    val formulaPassing = formulaResults?.count(FormulaResult::passes)
    val samples = (regexResults as? RegexTest.Tested)?.let { it.shouldMatch + it.shouldNotMatch }
    PracticeProgress(
        formulaPassing ?: samples?.count(SampleResult::passes) ?: 0,
        !isEmpty && (formulaResults?.any { !it.passes } == true || samples?.any { !it.passes } == true),
    )
    val description =
        stringResource(
            when {
                regex != null -> R.string.activities_code_regex_alternative
                spreadsheet -> R.string.activities_code_spreadsheet_alternative
                else -> R.string.activities_code_formula_alternative
            },
        )
    LaunchedEffect(pattern) {
        if (canAnswer && (formula != null || isEmpty)) {
            onAnswerChange(if (reading == FormulaReading.Readable) patternAnswer(pattern) else null)
        }
    }

    ActivityCanvas(description = description, gap = 16.dp) {
        if (!props.isExploring) {
            RichText(
                regex?.task ?: formula?.task.orEmpty(),
                style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium, lineHeight = 22.sp),
                literalNumbers = regex != null,
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PatternField(
                value,
                isRegex = regex != null,
                readOnly = props.isLocked || props.isChecked,
                focus = focus,
                placeholder = if (formula == null) null else formulaPlaceholder(names, spreadsheet),
            )
            // Main keeps a checked answer's keys, disabled, so nothing under them moves.
            SnippetBar(
                snippets = if (formula != null) formulaSnippets(names) else regexSnippets(),
                label = stringResource(R.string.activities_code_symbols),
                enabled = !props.isLocked && !props.isChecked,
                onInsert = { snippet ->
                    value.insertSnippet(snippet)
                    focus.requestFocus()
                },
            )
        }
        if (regex != null) {
            RegexExamples(regex, regexResults)
        }
        if (formula != null) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                FormulaStatus(reading, names, formulaPassing, formula.examples.size)
                FormulaExamples(formula, names, formulaResults)
            }
        }
        if (!props.isExploring && content.practice == null) {
            PatternHints(
                regex?.hints ?: formula?.hints.orEmpty(),
                props.isChecked,
                props.isLocked,
                literalNumbers = regex != null,
            )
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
    isRegex: Boolean,
    readOnly: Boolean,
    focus: FocusRequester,
    placeholder: String?,
) {
    val colors = MaterialTheme.colorScheme
    val style = MaterialTheme.zoonkType.code.copy(color = colors.onSurface)
    var focused by remember { mutableStateOf(false) }
    val label = stringResource(if (isRegex) R.string.activities_code_your_pattern else R.string.activities_code_your_formula)
    val delimiter = @Composable { Text("/", Modifier.clearAndSetSemantics {}, color = colors.onSurfaceVariant, style = style) }

    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .codeField(colors, focused)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        if (isRegex) delimiter()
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
                keyboardOptions = codeKeyboard,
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
        if (isRegex) delimiter()
    }
}

@Composable
private fun regexResults(
    fields: RegexFields,
    pattern: String,
    onTested: (RegexTest?) -> Unit,
): RegexTest? {
    val report by rememberUpdatedState(onTested)
    val sandbox = LocalCodeSandbox.current
    rememberSandboxRuntime(sandbox, SandboxLanguage.JavaScript)
    // Keyed without the pattern, so the last results stay on screen until the new ones arrive.
    var results by remember(sandbox, fields) { mutableStateOf<RegexTest?>(null) }
    LaunchedEffect(sandbox, fields, pattern) {
        if (pattern.isEmpty()) {
            results = null
            return@LaunchedEffect
        }
        report(null)
        val tested = sandbox.testRegex(pattern, fields.shouldMatch, fields.shouldNotMatch)
        results = tested
        report(tested)
    }
    return results
}

private const val SHOWN_START = 12

@Composable
private fun FormulaStatus(
    reading: FormulaReading?,
    names: List<String>,
    passing: Int?,
    total: Int,
) {
    val colors = MaterialTheme.colorScheme
    val status =
        if (passing == null) {
            formulaStatus(reading, names)
        } else {
            pluralStringResource(R.plurals.activities_code_examples_pass, passing, passing, total)
        }
    val candidates =
        listOf(
            formulaStatus(null, names),
            formulaStatus(FormulaReading.OpenBracket, names),
            formulaStatus(FormulaReading.Unfinished, names),
            pluralStringResource(R.plurals.activities_code_examples_pass, total, total, total),
            formulaStatus(FormulaReading.UnknownName(names.lastOrNull() ?: "x"), names),
            formulaStatus(FormulaReading.Unreadable("x".repeat(SHOWN_START + 1)), names),
        )
    val color =
        when {
            reading is FormulaReading.UnknownName || reading is FormulaReading.Unreadable -> colors.error
            passing == total -> colors.onTertiaryContainer
            else -> colors.onSurfaceVariant
        }
    PatternStatus(status, candidates, color)
}

@Composable
private fun PatternStatus(
    status: String,
    candidates: List<String>,
    color: Color,
) {
    val style = MaterialTheme.typography.bodyMedium
    Box(Modifier.fillMaxWidth()) {
        candidates.forEach { candidate ->
            Text(candidate, Modifier.alpha(0f).clearAndSetSemantics {}, style = style)
        }
        Text(status, Modifier.semantics { liveRegion = LiveRegionMode.Polite }, color = color, style = style)
    }
}

@Composable
private fun formulaStatus(
    reading: FormulaReading?,
    names: List<String>,
): String =
    when (reading) {
        FormulaReading.OpenBracket -> {
            stringResource(R.string.activities_code_formula_open_bracket)
        }

        FormulaReading.Unfinished -> {
            stringResource(R.string.activities_code_formula_unfinished)
        }

        is FormulaReading.UnknownName -> {
            stringResource(R.string.activities_code_formula_unknown_name, reading.name, formatList(names, currentLocale()))
        }

        is FormulaReading.Unreadable -> {
            val start = reading.readUpTo
            when {
                start.isEmpty() -> {
                    stringResource(R.string.activities_code_formula_unreadable)
                }

                else -> {
                    val tail = if (start.length > SHOWN_START) "…${start.takeLast(SHOWN_START)}" else start
                    stringResource(R.string.activities_code_formula_stopped_at, tail)
                }
            }
        }

        else -> {
            stringResource(R.string.activities_code_results_as_you_type)
        }
    }

@Composable
private fun RegexExamples(
    fields: RegexFields,
    result: RegexTest?,
) {
    val tested = result as? RegexTest.Tested
    val summary =
        tested?.let {
            val all = it.shouldMatch + it.shouldNotMatch
            val passing = all.count(SampleResult::passes)
            pluralStringResource(R.plurals.activities_code_examples_pass, passing, passing, all.size)
        }

    // Main's screen-reader summary: the pass total is announced while focus stays in the field.
    Column(
        Modifier.semantics {
            summary?.let {
                liveRegion = LiveRegionMode.Polite
                stateDescription = it
            }
        },
        verticalArrangement = Arrangement.spacedBy(20.dp),
    ) {
        SampleList(stringResource(R.string.activities_code_should_match), fields.shouldMatch, result, shouldMatch = true)
        SampleList(stringResource(R.string.activities_code_should_not_match), fields.shouldNotMatch, result, shouldMatch = false)
    }
}

/** Main's `RegexSampleList`. */
@Composable
private fun SampleList(
    label: String,
    samples: List<String>,
    result: RegexTest?,
    shouldMatch: Boolean,
) {
    val colors = MaterialTheme.colorScheme
    val tested = result as? RegexTest.Tested
    val results = if (shouldMatch) tested?.shouldMatch else tested?.shouldNotMatch
    val passing = results?.count(SampleResult::passes)
    val unfinished = if (shouldMatch) stringResource(R.string.activities_code_finish_pattern) else null
    val unsafe = if (shouldMatch) stringResource(R.string.activities_code_repeating_group) else null
    val problem =
        when (result) {
            RegexTest.Unfinished -> unfinished
            RegexTest.Unsafe -> unsafe
            else -> null
        }
    val note = problem ?: passing?.let { pluralStringResource(R.plurals.activities_code_pass_count, it, it, samples.size) }
    val destructive = (shouldMatch && result == RegexTest.Unsafe) || (passing != null && passing != samples.size)
    Column(Modifier.semantics { contentDescription = label }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        SampleListHeader(label, shouldMatch) { modifier ->
            val style = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum")
            Box(modifier, contentAlignment = Alignment.TopEnd) {
                val counts =
                    (0..samples.size).map { count ->
                        pluralStringResource(R.plurals.activities_code_pass_count, count, count, samples.size)
                    }
                for (candidate in counts + listOfNotNull(unfinished, unsafe)) {
                    Text(candidate, Modifier.alpha(0f).clearAndSetSemantics {}, style = style.copy(fontWeight = FontWeight.Medium))
                }
                if (note != null) {
                    Text(
                        note,
                        Modifier.matchParentSize().semantics { if (problem != null) liveRegion = LiveRegionMode.Polite },
                        color = if (destructive) colors.error else colors.onSurfaceVariant,
                        style = style.copy(fontWeight = if (destructive) FontWeight.Medium else FontWeight.Normal),
                        textAlign = TextAlign.End,
                    )
                }
            }
        }
        samples.forEachIndexed { index, sample -> SampleRow(sample, results?.getOrNull(index), shouldMatch) }
    }
}

@Composable
private fun SampleListHeader(
    label: String,
    showsProblems: Boolean,
    note: @Composable (Modifier) -> Unit,
) {
    val style = MaterialTheme.typography.titleSmall
    if (showsProblems) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(label, Modifier.weight(2f, fill = false).alignByBaseline(), style = style)
            note(Modifier.weight(3f).alignBy(FirstBaseline).padding(start = 12.dp))
        }
    } else {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, itemVerticalAlignment = Alignment.Bottom) {
            Text(label, style = style)
            note(Modifier)
        }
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
    val failing = result?.passes == false
    val words = if (shouldMatch) colors.onTertiaryContainer else colors.error
    val tint = if (shouldMatch) colors.tertiary else MaterialTheme.zoonk.destructive
    // Main's tested row: the right answer's line and tint when it passes, the wrong one's when it fails.
    val tone = answerTone(picked = false, result = result?.let { if (it.passes) AnswerResult.Right else AnswerResult.Wrong })
    val status =
        result?.let {
            stringResource(
                when {
                    it.passes && shouldMatch -> R.string.activities_code_sample_matches
                    it.passes -> R.string.activities_code_sample_doesnt_match
                    shouldMatch -> R.string.activities_code_sample_no_match
                    else -> R.string.activities_code_sample_matched
                },
            )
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
            .heightIn(min = 48.dp)
            .clip(shape)
            .background(colors.surface)
            .then(
                if (result == null) {
                    Modifier.border(1.dp, colors.outlineVariant, shape)
                } else {
                    Modifier.background(tone.container).border(tone.border, shape)
                },
            ).semantics(mergeDescendants = true) { status?.let { stateDescription = it } }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            marked,
            Modifier.weight(1f).fadingHorizontalScroll(rememberScrollState()),
            softWrap = false,
            style = MaterialTheme.zoonkType.code,
        )
        if (failing && status != null) {
            Text(
                status,
                Modifier.clearAndSetSemantics {},
                color = colors.error,
                style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium),
            )
        }
        if (result != null) {
            Icon(
                painterResource(if (result.passes) R.drawable.ic_check else R.drawable.ic_close),
                contentDescription = null,
                modifier = Modifier.size(18.dp),
                tint = if (result.passes) colors.tertiary else colors.error,
            )
        }
    }
}

/** Main's `FormulaExamples`: each example's cells, what it should give and what the formula gives. */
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

/** Main's `PatternHints`: one more at each tap, and every hint once checked. */
@Composable
private fun PatternHints(
    hints: List<PatternHint>,
    isChecked: Boolean,
    isLocked: Boolean,
    literalNumbers: Boolean,
) {
    var shown by rememberWork("shown") { mutableIntStateOf(0) }
    if (hints.isEmpty()) return
    // The hints a learner asked for stay through a check; the rest are in Explain.
    val visible = hints.take(shown.coerceIn(0, hints.size))

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (visible.isNotEmpty()) {
            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                visible.forEach { HintLine(it, literalNumbers) }
            }
        }
        // Main keeps the button, disabled, once a passing answer is checked.
        if (visible.size < hints.size) {
            OutlinedButton(onClick = { shown += 1 }, enabled = !isLocked && !isChecked) {
                Icon(painterResource(R.drawable.ic_lightbulb), null, Modifier.size(18.dp))
                Text(
                    stringResource(if (shown == 0) R.string.activities_code_show_hint else R.string.activities_code_show_another_hint),
                    Modifier.padding(start = 8.dp),
                )
            }
        }
    }
}

/** Main's one line: the mistake in bold, then what to try. */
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
