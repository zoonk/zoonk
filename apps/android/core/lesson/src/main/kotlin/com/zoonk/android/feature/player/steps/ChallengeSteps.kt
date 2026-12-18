package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.recode
import com.zoonk.android.feature.player.Verdict
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.challengeNames
import com.zoonk.android.feature.player.engine.challengeProgress
import com.zoonk.android.feature.player.engine.fillChallengeNames
import com.zoonk.android.feature.player.engine.pickChallengeChoice
import com.zoonk.android.feature.player.engine.verdict
import com.zoonk.android.feature.player.model.ChallengeMessage
import com.zoonk.android.feature.player.model.ChallengePanel
import com.zoonk.android.feature.player.model.ChallengeSlot
import com.zoonk.android.feature.player.model.ChallengeStepContent
import com.zoonk.android.feature.player.model.StepVisual
import com.zoonk.android.feature.questions.ChoiceRows
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.LessonVisual
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.glyph
import com.zoonk.android.ui.components.markColor
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.richLine
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType

/** The learner's colleagues' names for a challenge's `{{slot}}`s, read once for the lesson. */
val LocalChallengeTeam = staticCompositionLocalOf<List<String>?> { null }

private class ChallengeNames(
    val names: Map<String, String>,
) {
    fun fill(text: String) = fillChallengeNames(text, names)
}

@Composable
internal fun ChallengeView(
    content: ChallengeStepContent,
    state: LessonPlayerState,
    actions: StepActions,
    part: StepPart,
) {
    val progress = state.challengeProgress ?: return
    val team = LocalChallengeTeam.current
    val names = remember(content.team, team) { ChallengeNames(challengeNames(content.team, team)) }
    val node = progress.node
    val choice = progress.result

    val height = LocalStepViewHeight.current
    val spacing = if (node != null && height != null && height < 480.dp) 8.dp else 16.dp
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(spacing)) {
        when {
            progress.ending != null -> {
                if (part.showsScreen) QuestionTitle(names.fill(progress.ending.outcome))
            }

            node != null -> {
                if (part.showsScreen) {
                    if (progress.screen == 1) {
                        content.panels.forEach { DecisionPanel(it, names) }
                    } else {
                        progress.moves[progress.screen / 2 - 1]
                            .choice.timeJump
                            ?.panel
                            ?.let { DecisionPanel(it, names) }
                    }
                    node.messages.forEach { ChallengeMessageView(it, content.team, names) }
                    node.visual?.let { visual ->
                        val shown = remember(visual) { visual.recode<StepVisual, LessonVisual>() }
                        LessonVisual(shown, compact = true)
                    }
                    QuestionTitle(names.fill(node.prompt))
                }
                if (part.showsTurn) {
                    val picked = node.choices.indexOf(progress.pick)
                    val locked = state.challengeBack > 0
                    ChoiceRows(
                        options = node.choices.map { names.fill(it.text) },
                        picked = listOfNotNull(picked.takeIf { it >= 0 }),
                        enabled = !locked,
                        result = { index ->
                            if (!locked || index != picked) {
                                null
                            } else {
                                when (node.choices[index].verdict) {
                                    Verdict.Correct -> AnswerResult.Right
                                    Verdict.Almost -> AnswerResult.Guess
                                    else -> AnswerResult.Wrong
                                }
                            }
                        },
                        onPick = { index ->
                            val id = node.choices[index].id.takeUnless { index == picked }
                            actions.select(pickChallengeChoice(id, progress.confirmed))
                        },
                    )
                }
            }

            choice != null -> {
                if (part.showsScreen) {
                    val verdict = choice.verdict
                    val pick = names.fill(choice.text)
                    val line = richLine(pick)
                    val spoken = stringResource(R.string.conversation_you_said, line.spoken ?: line.text.text)
                    Surface(
                        modifier = Modifier.align(Alignment.End),
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        shape = MaterialTheme.shapes.large,
                    ) {
                        Row(
                            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                painterResource(verdict.tone.glyph()),
                                stringResource(verdict.label),
                                Modifier.size(18.dp),
                                tint = verdict.tone.markColor(),
                            )
                            RichText(
                                text = pick,
                                modifier = Modifier.clearAndSetSemantics { contentDescription = spoken },
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                    choice.timeJump?.let { jump ->
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            HorizontalDivider(Modifier.weight(1f))
                            Icon(
                                painterResource(R.drawable.ic_event_upcoming),
                                contentDescription = null,
                                modifier = Modifier.size(18.dp),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Text(
                                names.fill(jump.label),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                            HorizontalDivider(Modifier.weight(1f))
                        }
                        jump.panel?.let {
                            ChallengePanelView(
                                it,
                                names,
                                title =
                                    it.title?.takeUnless { title ->
                                        title.trim() ==
                                            jump.label.trim()
                                    },
                            )
                        }
                    }
                    choice.replies.forEach { ChallengeMessageView(it, content.team, names) }
                }
            }

            part.showsScreen -> {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    QuestionTitle(names.fill(content.title))
                    RichText(
                        text = names.fill(content.mission),
                        style = MaterialTheme.zoonkType.lessonText.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
                    )
                }
                content.panels.forEach { ChallengePanelView(it, names) }
            }
        }
    }
}

@Composable
private fun ChallengeAvatar(
    name: String,
    slot: ChallengeSlot?,
) {
    val ai = slot?.ai == true

    Box(
        modifier =
            Modifier
                .size(36.dp)
                .background(
                    if (ai) MaterialTheme.colorScheme.inverseSurface else MaterialTheme.colorScheme.surfaceContainerHighest,
                    CircleShape,
                ).clearAndSetSemantics {},
        contentAlignment = Alignment.Center,
    ) {
        if (ai) {
            Icon(
                painterResource(R.drawable.ic_smart_toy),
                contentDescription = null,
                modifier = Modifier.size(18.dp),
                tint = MaterialTheme.colorScheme.inverseOnSurface,
            )
        } else {
            Text(name.take(1).uppercase(), style = MaterialTheme.typography.labelLarge)
        }
    }
}

private val METRIC_NUMBER = Regex("""(?:[^\p{N}\s]{1,3}\s?)?[+−-]?\p{N}[\p{N}.,\s]*(?:%|\s?\p{L}{1,3})?""")

private class MetricValue(
    value: String,
) {
    val number = METRIC_NUMBER.matches(value)
    val text = if (number) value.replace(' ', '\u00a0') else value
}

@Composable
private fun DecisionPanel(
    panel: ChallengePanel,
    names: ChallengeNames,
) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            panel.title?.let {
                Text(
                    names.fill(it),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.Medium,
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                panel.metrics.forEach { metric ->
                    val value = MetricValue(names.fill(metric.`value`))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Text(
                            names.fill(metric.label),
                            Modifier.weight(1f).alignByBaseline(),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        Text(
                            value.text,
                            (if (value.number) Modifier else Modifier.weight(1f)).alignByBaseline(),
                            style = MaterialTheme.typography.bodyLarge.withTabularFigures(),
                            fontWeight = FontWeight.SemiBold,
                            textAlign = TextAlign.End,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ChallengePanelView(
    panel: ChallengePanel,
    names: ChallengeNames,
    title: String? = panel.title,
) {
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            title?.let {
                Text(
                    names.fill(it),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelLarge,
                )
            }
            FlowRow(
                maxItemsInEachRow = 2,
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                panel.metrics.forEach { metric ->
                    val value = MetricValue(names.fill(metric.`value`))
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            names.fill(metric.label),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Text(
                            value.text,
                            style =
                                if (value.number) {
                                    MaterialTheme.typography.titleLarge.withTabularFigures()
                                } else {
                                    MaterialTheme.typography.bodyLarge
                                },
                            fontWeight = FontWeight.SemiBold,
                        )
                        metric.note?.let {
                            Text(
                                names.fill(it),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }
            panel.note?.let {
                RichText(
                    text = names.fill(it),
                    style = MaterialTheme.typography.bodySmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
                )
            }
        }
    }
}

@Composable
private fun ChallengeMessageView(
    message: ChallengeMessage,
    slots: List<ChallengeSlot>,
    names: ChallengeNames,
) {
    val slot = slots.firstOrNull { it.id == message.from }
    val name = names.names[message.from] ?: message.from
    val role = slot?.takeUnless { it.ai || name == it.role }?.let { names.fill(it.role) }

    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        ChallengeAvatar(name, slot)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(name, Modifier.alignByBaseline(), style = MaterialTheme.typography.labelLarge)
                role?.let {
                    Text(
                        it,
                        Modifier.alignByBaseline(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            }
            RichText(text = names.fill(message.text), style = MaterialTheme.typography.bodyLarge)
        }
    }
}
