package com.zoonk.android.feature.questions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.OutputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.insert
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextFieldColors
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ObserveEdits
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.readOnlyFieldState
import com.zoonk.android.ui.format.currencyFor
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMoney
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.isAttachedUnit
import com.zoonk.android.ui.format.parseLocalizedNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import java.util.Locale

internal fun NumericEntry?.numberLocale(fallback: Locale): Locale = this?.locale?.let(Locale::forLanguageTag) ?: fallback

/** A typed or numeric answer once checked; the field shows only whether it was right. */
enum class AnswerMark { Correct, Wrong }

/**
 * A math problem's answer box (main's `NumericAnswerField`): the number in the learner's own way
 * of writing it, decimal comma included, its unit beside it and the entry's rule over it. The host
 * gets the number as it's typed, null while it isn't one; Done sends it, or says what to type. Once
 * checked it shows [checkedText] when the check writes the number its own way.
 */
@Composable
fun NumericAnswerField(
    entry: NumericEntry?,
    unit: NumericUnit?,
    mark: AnswerMark?,
    enabled: Boolean,
    onAnswer: (Answer?) -> Unit,
    onSubmit: (Answer) -> Unit,
    modifier: Modifier = Modifier,
    initialValue: Double? = null,
    initialDigits: Int = 20,
    checkedText: String? = null,
    question: String? = null,
) {
    val locale = entry.numberLocale(currentLocale())
    val number = initialValue?.let { formatNumber(it, locale, initialDigits, grouping = false) }
    val field = rememberTextFieldState(number.orEmpty())

    fun answerValue(text: String): Double? = if (text == number) initialValue else parseEntryAnswer(entry, text, locale)

    LaunchedEffect(initialValue) {
        if (number != null && answerValue(field.text.toString()) != initialValue) {
            field.setTextAndPlaceCursorAtEnd(number)
        }
    }
    val shown = checkedText?.takeIf { mark != null }?.let { readOnlyFieldState(it) } ?: field
    var invalid by rememberSaveable { mutableStateOf(false) }
    val locked = !enabled || mark != null

    fun submit() {
        if (locked) return
        val value = answerValue(field.text.toString())
        if (value == null) invalid = true else onSubmit(Answer.Numeric(value))
    }

    field.ObserveEdits {
        invalid = false
        onAnswer(answerValue(it)?.let(Answer::Numeric))
    }
    val rule = entry?.takeIf { it.kind != NumericEntry.Kind.Number }?.let { entryRule(it) }
    val hint = invalidHint(entry, locale)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // A typing error takes the rule's line; with no rule it goes under the field, so the field stays put.
        rule?.let { EntryNote(it, hint, invalid) }
        NumericBox(shown, unit, mark, locked, invalid, hint.takeIf { rule == null && invalid }, entry, question, ::submit)
    }
}

/** The rule and a typing error share one line's room, as tall as the taller of the two, so the field never moves. */
@Composable
private fun EntryNote(
    rule: String,
    hint: String,
    invalid: Boolean,
) {
    val hidden = Modifier.drawWithContent {}.clearAndSetSemantics {}
    val style = MaterialTheme.typography.bodySmall
    Box {
        Text(rule, if (invalid) hidden else Modifier, color = MaterialTheme.colorScheme.onSurfaceVariant, style = style)
        Text(
            hint,
            if (invalid) Modifier.semantics { liveRegion = LiveRegionMode.Polite } else hidden,
            color = MaterialTheme.colorScheme.error,
            style = style,
        )
    }
}

@Composable
private fun NumericBox(
    field: TextFieldState,
    unit: NumericUnit?,
    mark: AnswerMark?,
    locked: Boolean,
    invalid: Boolean,
    hint: String?,
    entry: NumericEntry?,
    question: String?,
    submit: () -> Unit,
) {
    val locale = entry.numberLocale(currentLocale())
    val attached = unit?.takeIf { isAttachedUnit(it.symbol) }
    val prefix =
        remember(unit, locale) {
            unit?.takeIf { it.position == NumericUnit.Position.Prefix }?.let {
                currencyFor(it.symbol)?.let { code -> formatMoney(1.0, code, locale).takeWhile { char -> !char.isDigit() } } ?: it.symbol
            }
        }
    val empty = field.text.isEmpty()
    val unitColor = MaterialTheme.colorScheme.onSurfaceVariant
    val yourAnswer = stringResource(R.string.questions_your_answer)
    OutlinedTextField(
        state = field,
        modifier = Modifier.fillMaxWidth().semantics { contentDescription = question ?: yourAnswer },
        placeholder = question?.let { { Text(yourAnswer) } },
        outputTransformation =
            when {
                prefix != null && !empty -> {
                    OutputTransformation {
                        val first = asCharSequence().firstOrNull()
                        if (first == '-') replace(0, 1, "−")
                        val start = if (first == '-' || first == '−' || first == '+') 1 else 0
                        insert(start, prefix)
                        addStyle(SpanStyle(color = unitColor), start, start + prefix.length)
                    }
                }

                attached != null -> {
                    OutputTransformation {
                        if (length > 0) {
                            append(attached.symbol)
                            addStyle(SpanStyle(color = unitColor), length - attached.symbol.length, length)
                        }
                    }
                }

                else -> {
                    null
                }
            },
        readOnly = locked,
        textStyle = MaterialTheme.zoonkType.lessonText.withTabularFigures(),
        // Material shows a prefix or suffix only once the label floats; a unit stays in view, as on main.
        leadingIcon =
            if (prefix != null && empty) {
                { Text(prefix.trimEnd(), style = MaterialTheme.typography.bodyLarge) }
            } else {
                null
            },
        trailingIcon =
            unit?.takeIf { it.position == NumericUnit.Position.Suffix && it != attached }.let { suffix ->
                if (suffix == null && mark == null) return@let null
                {
                    Row(
                        Modifier.padding(end = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        suffix?.let { Text(it.symbol, style = MaterialTheme.typography.bodyLarge) }
                        mark?.let { MarkIcon(it) }
                    }
                }
            },
        supportingText = hint?.let { { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) } },
        isError = invalid,
        keyboardOptions =
            KeyboardOptions(
                // A phone's number pad has no slash, so a fraction box opens the full keyboard.
                keyboardType = if (entry?.kind == NumericEntry.Kind.Fraction) KeyboardType.Text else KeyboardType.DecimalSigned,
                imeAction = ImeAction.Done,
                autoCorrectEnabled = false,
            ),
        onKeyboardAction = { submit() },
        lineLimits = TextFieldLineLimits.SingleLine,
        colors = markColors(mark),
        // Main's checked field drops its focus ring, so the verdict's line is the only one.
        focusRing = mark == null,
        minHeight = ANSWER_FIELD_HEIGHT,
    )
}

/** A short typed answer, a word or a term (main's `TypedAnswerField`); Done sends it. */
@Composable
fun TypedAnswerField(
    mark: AnswerMark?,
    enabled: Boolean,
    onAnswer: (Answer?) -> Unit,
    onSubmit: (Answer) -> Unit,
    modifier: Modifier = Modifier,
    initialText: String = "",
) {
    val field = rememberTextFieldState(initialText)
    val locked = !enabled || mark != null

    // Main's label is for TalkBack only; the question over the field already says what goes in it.
    val yourAnswer = stringResource(R.string.questions_your_answer)
    field.ObserveEdits { onAnswer(it.trim().takeIf(String::isNotEmpty)?.let(Answer::Text)) }
    OutlinedTextField(
        state = field,
        maxLength = MAX_TYPED_ANSWER,
        modifier = modifier.fillMaxWidth().semantics { contentDescription = yourAnswer },
        readOnly = locked,
        textStyle = MaterialTheme.zoonkType.lessonText,
        trailingIcon = mark?.let { { MarkIcon(it) } },
        keyboardOptions =
            KeyboardOptions(
                capitalization = KeyboardCapitalization.None,
                autoCorrectEnabled = false,
                imeAction = ImeAction.Done,
            ),
        onKeyboardAction = {
            val answer = field.text.trim().toString()
            if (!locked && answer.isNotEmpty()) onSubmit(Answer.Text(answer))
        },
        lineLimits = TextFieldLineLimits.SingleLine,
        colors = markColors(mark),
        // Main's checked field drops its focus ring, so the verdict's line is the only one.
        focusRing = mark == null,
        minHeight = ANSWER_FIELD_HEIGHT,
    )
}

/** A fraction box takes "2/3"; a whole-number box refuses decimals. */
fun parseEntryAnswer(
    entry: NumericEntry?,
    text: String,
    locale: Locale,
): Double? {
    if (entry?.kind == NumericEntry.Kind.Fraction && '/' in text) {
        val parts = text.trim().split('/')
        if (parts.size != 2) return null
        val numerator = parseLocalizedNumber(parts[0], locale) ?: return null
        val denominator = parseLocalizedNumber(parts[1], locale)?.takeIf { it != 0.0 } ?: return null
        return numerator / denominator
    }

    val value = parseLocalizedNumber(text, locale)
    return if (entry?.kind == NumericEntry.Kind.Integer && value != null && value % 1 != 0.0) null else value
}

@Composable
private fun MarkIcon(mark: AnswerMark) {
    Icon(
        painter = painterResource(if (mark == AnswerMark.Correct) R.drawable.ic_check else R.drawable.ic_close),
        contentDescription =
            stringResource(if (mark == AnswerMark.Correct) R.string.questions_mark_correct else R.string.questions_mark_wrong),
        tint = if (mark == AnswerMark.Correct) MaterialTheme.colorScheme.onTertiaryContainer else MaterialTheme.colorScheme.error,
    )
}

/** Main's answer field (`ANSWER_GROUP_CLASS`): `h-14`, taller than a form's field. */
private val ANSWER_FIELD_HEIGHT = 56.dp

/** A checked field keeps its words readable and takes the result's line. */
@Composable
private fun markColors(mark: AnswerMark?): TextFieldColors {
    val line =
        when (mark) {
            AnswerMark.Correct -> MaterialTheme.colorScheme.tertiary

            // The wrong row's red, as main's field takes `border-destructive`; the deeper `error` is for words.
            AnswerMark.Wrong -> MaterialTheme.zoonk.destructive

            null -> return OutlinedTextFieldDefaults.colors()
        }
    return OutlinedTextFieldDefaults.colors(focusedBorderColor = line, unfocusedBorderColor = line)
}

@Composable
fun decimalEntryRule(places: Int): String =
    if (places == 0) {
        stringResource(R.string.questions_entry_round_to_whole)
    } else {
        pluralStringResource(R.plurals.questions_entry_decimals, places, places)
    }

@Composable
private fun entryRule(entry: NumericEntry): String =
    when (entry.kind) {
        NumericEntry.Kind.Decimals -> decimalEntryRule(entry.places ?: 0)
        NumericEntry.Kind.Fraction -> stringResource(R.string.questions_entry_fraction)
        NumericEntry.Kind.Integer -> stringResource(R.string.questions_entry_integer)
        NumericEntry.Kind.Number -> ""
    }

@Composable
private fun invalidHint(
    entry: NumericEntry?,
    locale: Locale,
): String {
    val example = formatNumber(DECIMAL_EXAMPLE, locale)
    return when (entry?.kind) {
        NumericEntry.Kind.Fraction -> stringResource(R.string.questions_invalid_fraction, example)
        NumericEntry.Kind.Integer -> stringResource(R.string.questions_invalid_integer)
        else -> stringResource(R.string.questions_invalid_number, example)
    }
}

/** The contract takes up to 500 characters. */
private const val MAX_TYPED_ANSWER = 500
private const val DECIMAL_EXAMPLE = 2.5
