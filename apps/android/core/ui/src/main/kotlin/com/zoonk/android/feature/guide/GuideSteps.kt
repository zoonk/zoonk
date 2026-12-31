package com.zoonk.android.feature.guide

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.setup.BUDDY_FACE
import com.zoonk.android.feature.onboarding.setup.BUDDY_GAP
import com.zoonk.android.ui.components.GoalRing
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.factsLine

/**
 * Personalize's line wherever the first mission's steps show: what's left to answer ([planQuestions], and the level test
 * when [testMinutes] is set), "Optional".
 */
@Composable
fun personalizeLine(
    planQuestions: Long,
    testMinutes: Long?,
): String {
    val questions = planQuestions.toInt()
    val what =
        when {
            testMinutes == null && questions == 0 -> null
            testMinutes == null -> pluralStringResource(R.plurals.onboarding_guide_questions, questions, questions)
            questions == 0 -> stringResource(R.string.onboarding_guide_short_test)
            else -> pluralStringResource(R.plurals.onboarding_guide_questions_and_test, questions, questions)
        }
    return factsLine(what, stringResource(R.string.onboarding_guide_optional))
}

/** Where a step of the way to the plan stands: done, the one to do now, put off by the learner, or after the current one. */
enum class GuideMark { Done, Current, Later, Todo }

/**
 * One step of the way from a goal to its plan: its [mark], its [icon] while it isn't done, its [title] and one [line] under
 * it. A step on its way ([progress], its share of the usual time) rings its mark as it fills, and turns past it ([moving]).
 */
@Immutable
data class GuideStep(
    val key: String,
    val mark: GuideMark,
    @param:DrawableRes val icon: Int,
    val title: String,
    val line: String? = null,
    val progress: Float? = null,
    val moving: Boolean = false,
)

/**
 * Main's `GuideSteps`: the first mission's steps as one line from the goal to the plan. Done steps are checked and quiet,
 * the current one is large with its mark lit, and the ones after it say what they are in one line.
 */
@Composable
fun GuideSteps(
    steps: List<GuideStep>,
    modifier: Modifier = Modifier,
) {
    val line = MaterialTheme.colorScheme.outlineVariant
    Column(modifier.fillMaxWidth()) {
        steps.forEachIndexed { index, step ->
            GuideRow(step, above = index > 0, below = index < steps.lastIndex, line = line)
        }
    }
}

@Composable
private fun GuideRow(
    step: GuideStep,
    above: Boolean,
    below: Boolean,
    line: Color,
) {
    val state =
        when (step.mark) {
            GuideMark.Done -> stringResource(R.string.learn_step_done)
            GuideMark.Current -> stringResource(R.string.onboarding_guide_now)
            GuideMark.Later, GuideMark.Todo -> null
        }
    Row(
        Modifier
            .fillMaxWidth()
            .height(IntrinsicSize.Min)
            .semantics(mergeDescendants = true) { state?.let { stateDescription = it } },
        horizontalArrangement = Arrangement.spacedBy(BUDDY_GAP),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.width(BUDDY_FACE * glyphScale()).fillMaxHeight(), contentAlignment = Alignment.Center) {
            Column(Modifier.fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.width(1.dp).weight(1f).background(if (above) line else Color.Transparent))
                Box(Modifier.width(1.dp).weight(1f).background(if (below) line else Color.Transparent))
            }
            GuideStepMark(step)
        }
        Column(Modifier.weight(1f).padding(vertical = if (step.mark == GuideMark.Current) 20.dp else 16.dp)) {
            Text(
                step.title,
                style =
                    when (step.mark) {
                        GuideMark.Current -> MaterialTheme.typography.titleLarge
                        GuideMark.Todo -> MaterialTheme.typography.titleMedium
                        GuideMark.Done, GuideMark.Later -> MaterialTheme.typography.bodyLarge
                    },
                color =
                    if (step.mark == GuideMark.Done ||
                        step.mark == GuideMark.Later
                    ) {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        Color.Unspecified
                    },
            )
            step.line?.let {
                Text(
                    it,
                    Modifier.padding(top = if (step.mark == GuideMark.Current) 6.dp else 2.dp),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyLarge,
                )
            }
        }
    }
}

@Composable
private fun GuideStepMark(step: GuideStep) {
    val scale = glyphScale()
    val lit = MaterialTheme.colorScheme.tertiary
    val surface = MaterialTheme.colorScheme.surface
    when (step.mark) {
        GuideMark.Done -> {
            Box(Modifier.size(PASSED * scale).clip(CircleShape).background(lit), contentAlignment = Alignment.Center) {
                Icon(
                    painterResource(R.drawable.ic_check),
                    contentDescription = null,
                    Modifier.size(ICON * scale),
                    tint = MaterialTheme.colorScheme.onTertiary,
                )
            }
        }

        GuideMark.Current -> {
            val progress = step.progress
            Box(
                Modifier
                    .requiredSize((BUDDY_FACE + HALO * 2) * scale)
                    .clip(CircleShape)
                    .background(if (progress == null) lit.copy(alpha = HALO_ALPHA) else surface),
                contentAlignment = Alignment.Center,
            ) {
                if (progress != null) {
                    GoalRing(progress, size = BUDDY_FACE * scale, moving = step.moving) { CurrentIcon(step.icon, scale) }
                } else {
                    Box(
                        Modifier
                            .size(BUDDY_FACE * scale)
                            .clip(CircleShape)
                            .background(surface)
                            .background(lit.copy(alpha = LIT_ALPHA))
                            .border(2.dp, lit, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) { CurrentIcon(step.icon, scale) }
                }
            }
        }

        GuideMark.Later -> {
            Box(
                Modifier
                    .size(
                        PASSED * scale,
                    ).background(surface, CircleShape)
                    .dashedBorder(1.5.dp, MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = LATER_ALPHA), CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(R.drawable.ic_remove),
                    contentDescription = null,
                    Modifier.size(ICON * scale),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        GuideMark.Todo -> {
            Box(
                Modifier
                    .size(
                        UPCOMING * scale,
                    ).clip(CircleShape)
                    .background(surface)
                    .border(1.dp, MaterialTheme.colorScheme.outlineVariant, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(step.icon),
                    contentDescription = null,
                    Modifier.size(ICON * scale),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun CurrentIcon(
    @DrawableRes icon: Int,
    scale: Float,
) {
    Icon(
        painterResource(icon),
        contentDescription = null,
        Modifier.size(CURRENT_ICON * scale),
        tint = MaterialTheme.colorScheme.onTertiaryContainer,
    )
}

/** The current step's glow around its mark, past the column. */
private val HALO: Dp = 6.dp
private val PASSED: Dp = 28.dp
private val UPCOMING: Dp = 32.dp
private val ICON: Dp = 16.dp
private val CURRENT_ICON: Dp = 22.dp
private const val HALO_ALPHA = 0.14f
private const val LIT_ALPHA = 0.1f
private const val LATER_ALPHA = 0.6f
