package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldBuffer
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.then
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.graphics.get
import com.zoonk.android.R
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.fitTo
import com.zoonk.android.ui.components.readOnlyFieldState
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.api.models.NewPageRoleEnded
import com.zoonk.api.models.ProfileDate
import java.time.LocalDate

/** A month and a year as they're typed, so half a year stays on the screen. */
@Stable
internal class TypedDate(
    val year: TextFieldState,
    private val monthState: MutableState<Int?>,
) {
    var month by monthState

    /** Null without a year, or one nobody could mean. */
    val date: NewPageRoleEnded? get() =
        number
            ?.takeIf {
                it in FIRST_YEAR..LAST_YEAR
            }?.let { NewPageRoleEnded(year = it, month = month?.toLong()) }

    private val number get() = year.words.toLongOrNull()

    /** A whole year nobody could mean, or a part of one. */
    val isInvalid get() = year.words.isNotEmpty() && date == null

    /** Half a year isn't wrong yet. */
    val isWrong get() = year.words.length == YEAR_LENGTH && isInvalid

    companion object {
        const val YEAR_LENGTH = 4
        const val FIRST_YEAR = 1900L
        const val LAST_YEAR = 2100L
    }
}

@Composable
internal fun rememberTypedDate(date: ProfileDate?): TypedDate {
    val year = rememberTextFieldState(date?.year?.toString().orEmpty())
    val month = rememberSaveable { mutableStateOf(date?.month?.toInt()) }
    return remember(year, month) { TypedDate(year, month) }
}

internal fun NewPageRoleEnded.months(missing: Long): Long = year * MONTHS + (month ?: missing)

/** When something started or ended: the year, and the month for whoever remembers it. */
@Composable
internal fun DateField(
    label: String,
    date: TypedDate,
    /** Drawn in the fields' place while there's no date to give, such as "Now". */
    instead: String? = null,
) = FieldGroup(label) {
    if (instead == null) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            MonthSelect(date.month, onPick = { date.month = it }, Modifier.weight(1f))
            YearField(date.year, date.isWrong, stringResource(R.string.people_year), Modifier.weight(1f))
        }
    } else {
        OutlinedTextField(
            state = readOnlyFieldState(instead),
            modifier = Modifier.fillMaxWidth(),
            enabled = false,
            readOnly = true,
            lineLimits = TextFieldLineLimits.SingleLine,
        )
    }
}

/** The months by name; none is picked until they pick it. */
@Composable
internal fun MonthSelect(
    month: Int?,
    onPick: (Int?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val label = stringResource(R.string.people_month)
    val name = { value: Int? ->
        value?.let { formatDate(LocalDate.now().withDayOfMonth(1).withMonth(it), locale, DateStyle.MonthName) }
            ?: label
    }
    MenuSelect(
        label = label,
        options = listOf(null) + (1..MONTHS.toInt()),
        value = month,
        optionLabel = { name(it) },
        onPick = onPick,
        modifier = modifier,
        valueLabel = name(month),
    )
}

@Composable
internal fun YearField(
    year: TextFieldState,
    isWrong: Boolean,
    placeholder: String,
    modifier: Modifier = Modifier,
) {
    val spoken = stringResource(R.string.people_year)
    OutlinedTextField(
        state = year,
        modifier = modifier.semantics { contentDescription = spoken },
        placeholder = { Text(placeholder) },
        isError = isWrong,
        inputTransformation = OnlyDigits.then(InputTransformation.fitTo(TypedDate.YEAR_LENGTH)),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        lineLimits = TextFieldLineLimits.SingleLine,
    )
}

private object OnlyDigits : InputTransformation {
    override fun TextFieldBuffer.transformInput() {
        if (asCharSequence().any { it !in '0'..'9' }) replace(0, length, asCharSequence().filter { it in '0'..'9' })
    }
}

private const val MONTHS = 12L
