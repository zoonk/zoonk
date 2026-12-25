package com.zoonk.android.app.shell

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.brands.BrandMark
import com.zoonk.android.feature.brands.mark
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.LetterMark
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.components.flagEmoji
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.components.goalSpokenName
import com.zoonk.android.ui.components.markLetter
import com.zoonk.api.models.LearnerSummaryGoal

/** The goals that fill the learner's slots: those they follow now, without a quick explanation (main's `getHeldGoals`). */
internal fun List<LearnerSummaryGoal>.held(): List<LearnerSummaryGoal> =
    filter { it.kind != LearnerSummaryGoal.Kind.EXPLAIN && it.status == LearnerSummaryGoal.Status.ACTIVE }

/**
 * Main's `GoalSlots`: the learner's goals fill every slot they study at once, and what they tried to start is the dashed one
 * that doesn't fit: [waitingName] gives it its letter over its label, a new goal with no name yet a plus, which says it alone.
 */
@Composable
internal fun GoalSlots(
    goals: List<LearnerSummaryGoal>,
    waitingLabel: String,
    waitingName: String?,
    modifier: Modifier = Modifier,
) {
    val yourGoals = stringResource(R.string.goal_switcher_your_goals)
    val least = SLOT_WIDTH * glyphScale()
    // Main's auto-fill grid: as many columns as fit, each widened to share the row, so the slots spread across it.
    BoxWithConstraints(modifier.widthIn(max = SLOTS_WIDTH).semantics { contentDescription = yourGoals }) {
        val columns = ((maxWidth + SLOT_GAP) / (least + SLOT_GAP)).toInt().coerceAtLeast(1)
        val cell = (maxWidth - SLOT_GAP * (columns - 1)) / columns
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(SLOT_GAP),
            verticalArrangement = Arrangement.spacedBy(SLOT_GAP),
            maxItemsInEachRow = columns,
        ) {
            goals.forEach { goal ->
                GoalSlot(
                    letter = goal.displayName,
                    flag = goal.languageFlag,
                    label = goal.displayName,
                    spoken = goalSpokenName(goal.displayName, goal.targetLanguage, goal.targetRegion, goal.company?.mark),
                    width = cell,
                    company = goal.company?.mark,
                )
            }
            GoalSlot(letter = waitingName, flag = null, label = waitingLabel, spoken = null, width = cell, dashed = true)
        }
    }
}

@Composable
private fun GoalSlot(
    letter: String?,
    flag: String?,
    label: String,
    spoken: String?,
    width: Dp,
    dashed: Boolean = false,
    company: BrandMark? = null,
) {
    val colors = MaterialTheme.colorScheme
    val emoji = flag?.let(::flagEmoji)
    val scale = glyphScale()
    val tile =
        if (dashed) {
            Modifier.dashedBorder(2.dp, colors.onSurfaceVariant.copy(alpha = 0.5f), RoundedCornerShape(SLOT_RADIUS))
        } else {
            Modifier.background(colors.surfaceContainerHigh, RoundedCornerShape(SLOT_RADIUS))
        }

    Column(
        Modifier.width(width),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(
            Modifier.size(SLOT_SIZE * scale).then(tile).clearAndSetSemantics { if (letter == null) contentDescription = label },
            contentAlignment = Alignment.Center,
        ) {
            when {
                company != null -> {
                    CompanyMark(company, size = companyMarkSize(32.dp))
                }

                emoji != null -> {
                    Text(emoji, style = MaterialTheme.typography.titleLarge)
                }

                letter == null -> {
                    Icon(
                        painterResource(R.drawable.ic_add),
                        contentDescription = null,
                        tint = colors.onSurfaceVariant,
                        modifier =
                            Modifier.size(24.dp * scale),
                    )
                }

                else -> {
                    LetterMark(
                        letter = markLetter(letter),
                        size = 24.dp * scale,
                        share = 0.75f,
                        color = colors.onSurface,
                        style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Medium),
                    )
                }
            }
        }
        if (letter == null) return@Column
        Text(
            label,
            modifier = spoken?.let { Modifier.semantics { contentDescription = it } } ?: Modifier,
            color = if (dashed) colors.onSurface else colors.onSurfaceVariant,
            fontWeight = if (dashed) FontWeight.Medium else null,
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

private val SLOT_SIZE = 56.dp
private val SLOT_WIDTH = 72.dp
private val SLOT_RADIUS = 16.dp
private val SLOT_GAP = 12.dp
private val SLOTS_WIDTH = 576.dp
