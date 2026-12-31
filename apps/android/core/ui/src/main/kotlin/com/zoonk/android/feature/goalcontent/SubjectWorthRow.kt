package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatProgressShare
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.PathSyllabusSubject

/** The share of the exam it counts for, 0 where the notice doesn't say. */
internal val PathSyllabusSubject.worth: Double get() = (displayWeight?.percent?.toDouble() ?: 0.0) / 100

/**
 * Main's `SubjectWorthRow`: a bar as long as what the subject counts for beside [most], the one that counts most, filled as far
 * as the learner is ready in it, so the gray left is what's still to win.
 */
@Composable
internal fun SubjectWorthRow(
    subject: PathSyllabusSubject,
    most: Double,
    alsoIn: String?,
    questions: Boolean,
    wide: Boolean,
    onClick: () -> Unit,
) {
    val outside = subject.notPlannedReason?.let { planOutsideReason(it.value, module = false) }
    val lines = listOfNotNull(alsoIn, outside)

    ListRow(
        headline = {
            // The bars need their whole length to compare, so on a phone they take a line of their own.
            if (wide) {
                Row(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
                    SubjectName(subject, lines, Modifier.weight(1f))
                    if (questions) SubjectQuestions(subject)
                    WorthBar(subject, most, Modifier.weight(1f, fill = false).widthIn(max = WIDEST_BAR))
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    SubjectName(subject, lines)
                    WorthBar(subject, most)
                }
            }
        },
        onClick = onClick,
    )
}

@Composable
private fun WorthBar(
    subject: PathSyllabusSubject,
    most: Double,
    modifier: Modifier = Modifier,
) {
    val planned = subject.notPlannedReason == null
    val preparation = subject.preparation?.takeIf { planned }
    val length = (subject.worth / most).toFloat().coerceIn(SHORTEST_BAR, 1f)
    val number = formatProgressShare(subject.worth, currentLocale())
    val ready = preparation?.let { stringResource(R.string.goalcontent_subject_preparation, formatProgressShare(it, currentLocale())) }
    val style = MaterialTheme.zoonkType.data
    val numberWidth = with(LocalDensity.current) { style.fontSize.toDp() } * NUMBER_EMS

    Row(
        modifier.clearAndSetSemantics { contentDescription = listOfNotNull(number, ready).joinToString() },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CoverageBar(studied = preparation ?: 0.0, modifier = Modifier.weight(length).height(8.dp))
        Text(
            number,
            Modifier.width(numberWidth),
            color = if (planned) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
            style = style,
            maxLines = 1,
        )
        if (length < 1f) Spacer(Modifier.weight(1f - length))
    }
}

private val WIDEST_BAR = 320.dp

private const val SHORTEST_BAR = 0.02f

/** Room for "100%" at the learner's text size, so every bar has the same room. */
private const val NUMBER_EMS = 2.7f
