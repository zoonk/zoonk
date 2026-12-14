package com.zoonk.android.feature.focustest

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.exam.AreaDot
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.FocusTestFocusRow
import com.zoonk.api.models.FocusTestSubject

private val FocusTestSubject.shownName: String get() = shortName ?: name

/** Main's `FocusSubjects`: the subjects to focus on, each in an amber highlight with a crosshair and how its answers went. */
@Composable
internal fun FocusSubjects(
    rows: List<FocusTestFocusRow>,
    subjects: List<FocusTestSubject>,
    ranked: Boolean = false,
) {
    val tint = MaterialTheme.zoonk.warning

    Column(Modifier.bleed(LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(FOCUS_ROW_GAP)) {
        rows.forEachIndexed { index, row ->
            val subject = subjects.firstOrNull { it.key == row.subject.key }
            ListRow(
                headline = { Text(row.subject.shortName ?: row.subject.name, fontWeight = FontWeight.Medium) },
                modifier = Modifier.heightIn(min = FOCUS_ROW_HEIGHT),
                highlighted = true,
                highlightColor = tint.copy(alpha = FOCUS_TINT),
                highlightShape = RoundedCornerShape(ZoonkRadius.xxl),
                leading = {
                    if (ranked) {
                        Text(
                            (index + 1).toString(),
                            color = tint,
                            fontWeight = FontWeight.SemiBold,
                        )
                    } else {
                        MarkIcon(R.drawable.ic_my_location, tint = tint)
                    }
                },
                meta = subject?.let { { SubjectResult(it) } },
            )
        }
    }
}

@Composable
internal fun SubjectAnswers(subjects: List<FocusTestSubject>) {
    val results = subjects.filterNot { it.state == FocusTestSubject.State.NOT_ASKED }
    if (results.isEmpty()) return

    Column {
        SectionHeader(stringResource(R.string.goalcontent_written_answers))
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            results.forEachIndexed { index, subject ->
                if (index > 0) ListDivider()
                val unchecked = subject.state == FocusTestSubject.State.NOT_CHECKED
                ListRow(
                    headline = {
                        Text(
                            subject.shownName,
                            color = if (unchecked) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                        )
                    },
                    leading = {
                        if (unchecked) MarkIcon(R.drawable.ic_edit) else AreaDot(subject.colorKey)
                    },
                    meta = { SubjectResult(subject) },
                )
            }
        }
    }
}

/** "not in this test", or the answers as cells (right, wrong, not known) and "1 of 4"; TalkBack hears the state in words. */
@Composable
private fun SubjectResult(subject: FocusTestSubject) {
    val spoken = subjectStateText(subject)
    if (subject.state == FocusTestSubject.State.NOT_CHECKED) {
        Text(stringResource(R.string.focustest_not_in_test), Modifier.clearAndSetSemantics { spoken?.let { contentDescription = it } })
        return
    }
    if (subject.state != FocusTestSubject.State.ANSWERED) return
    val chosen = (subject.asked - subject.dontKnow).toInt()

    Row(
        Modifier.clearAndSetSemantics { spoken?.let { contentDescription = it } },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        AnswerCells(subject)
        Text(
            if (chosen > 0) stringResource(R.string.focustest_right_of, subject.right.toInt(), chosen) else "–",
            Modifier.widthIn(min = 40.dp),
            color = MaterialTheme.colorScheme.onSurface,
            textAlign = TextAlign.End,
            maxLines = 1,
            style = MaterialTheme.zoonkType.data,
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AnswerCells(subject: FocusTestSubject) {
    val chosen = (subject.asked - subject.dontKnow).toInt()
    val right = subject.right.toInt()
    val dark = MaterialTheme.colorScheme.background.luminance() < HALF
    val unknown = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = if (dark) UNKNOWN_ALPHA_DARK else UNKNOWN_ALPHA)
    val cells =
        List(right) { MaterialTheme.colorScheme.tertiary } +
            List(chosen - right) { MaterialTheme.colorScheme.error } +
            List(subject.dontKnow.toInt()) { unknown }
    val scale = glyphScale()

    FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.End), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        cells.forEach { Box(Modifier.size(12.dp * scale).clip(RoundedCornerShape(3.dp * scale)).background(it)) }
    }
}

private const val FOCUS_TINT = 0.1f

/** Main's `gap-2` between the tints, less the 2dp each highlight keeps from its row's edge. */
private val FOCUS_ROW_GAP = 4.dp

/** Main's `min-h-14` tint, plus the 2dp each highlight keeps from its row's edge. */
private val FOCUS_ROW_HEIGHT = 60.dp
private const val UNKNOWN_ALPHA = 0.3f
private const val UNKNOWN_ALPHA_DARK = 0.55f
private const val HALF = 0.5f
