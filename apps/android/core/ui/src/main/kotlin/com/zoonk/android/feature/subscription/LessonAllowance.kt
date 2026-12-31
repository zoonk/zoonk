package com.zoonk.android.feature.subscription

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.AllowanceCells
import com.zoonk.android.ui.components.AllowanceReadout
import com.zoonk.android.ui.components.ReadoutWords
import com.zoonk.android.ui.components.comesBackReadout
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

/**
 * Main's `LessonAllowance`: the free lessons drawn where a learner plans around them, what's left of how many as the
 * figure, when more come back beside it, and a cell for each lesson.
 */
@Composable
fun LessonAllowance(
    shown: ShownAllowance,
    modifier: Modifier = Modifier,
) {
    val locale = currentLocale()
    val left = formatNumber(shown.left.toDouble(), locale)
    val total = formatNumber(shown.total.toDouble(), locale)

    AllowanceReadout(
        left = shown.left,
        total = shown.total,
        leftWords = ReadoutWords(stringResource(R.string.limit_left_of_total, left, total), left),
        modifier = modifier,
        back = comesBackReadout(shown.limit),
    )
}

/** The cells with how many are left beside them ("2 left"), at a row's end. [words] says something else there, such as when more come back. */
@Composable
fun AllowanceLeft(
    shown: ShownAllowance,
    words: String =
        pluralStringResource(R.plurals.limit_left, shown.left, formatNumber(shown.left.toDouble(), currentLocale())),
) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
        AllowanceCells(shown.left, shown.total)
        Text(words, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.data.withTabularFigures())
    }
}
