package com.zoonk.android.feature.conversation

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechStatusIcon
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.ui.components.BrainPowerCount
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LanguageCallFeedback
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationResult
import com.zoonk.api.models.LanguageConversationResultFeedback

/**
 * Main's call result, a step at a time: the stars it earned under the call's title, what went well, what to improve (one
 * better way to say something, goals still to get across, words to practice), then the Brain Power it earned. Only a
 * phase's boss call has a verdict; every other call is a lesson. Each Continue names the step it opens, and the buddy's
 * [ask] ends the bar on every step.
 */
@Composable
internal fun ConversationResult(
    conversation: LanguageConversation,
    result: LanguageConversationResult,
    speech: SpeechPlayer,
    onContinue: () -> Unit,
    onClose: () -> Unit,
    onSubscribe: () -> Unit,
    ask: (@Composable () -> Unit)?,
    actions: ResultActions,
    page: StoryOpening? = null,
) {
    val feedback = (result.feedback as? LanguageConversationResultFeedback.LanguageCallFeedbackValue)?.value
    val language = conversation.targetLanguage
    val met = conversation.objectives.filter { it.met }
    val missed = conversation.objectives.filterNot { it.met }
    val wentWell = stringResource(R.string.conversation_went_well)
    val toImprove = stringResource(R.string.conversation_to_improve)
    val steps =
        buildList {
            add(ResultStep(null, centered = true) { StarsStep(conversation, result, onSubscribe) })
            if (met.isNotEmpty() || feedback?.wentWell.orEmpty().isNotEmpty()) {
                add(ResultStep(wentWell) { WentWellStep(feedback, language, met.map { it.label }) })
            }
            if (missed.isNotEmpty() || feedback?.improve != null || feedback?.pronunciation.orEmpty().isNotEmpty()) {
                add(ResultStep(toImprove) { ImproveStep(feedback, language, missed.map { it.label }, speech) })
            }
            if (result.brainPower > 0) add(ResultStep(null, centered = true) { EarnedStep(result.brainPower) })
        }

    ResultSteps(
        steps,
        page,
        onClose,
        wayOn = stringResource(R.string.steps_continue),
        onWayOn = onContinue,
        ask = ask,
        retry = actions.tryAgain,
        yourCalls = actions.yourCalls,
        retryLabel = R.string.conversation_call_again,
    )
}

/** Main's `StarsStep`: the three stars a call can earn, each under what earns it, and the call's title or a boss's verdict. */
@Composable
private fun StarsStep(
    conversation: LanguageConversation,
    result: LanguageConversationResult,
    onSubscribe: () -> Unit,
) {
    val boss =
        conversation.challenge == LanguageConversation.Challenge.BOSS ||
            conversation.challenge == LanguageConversation.Challenge.FINAL_BOSS

    Column(Modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Stars(conversation, result)
        Column(
            Modifier.padding(top = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            val title =
                if (boss) {
                    stringResource(
                        if (result.passed) R.string.conversation_challenge_passed else R.string.conversation_not_this_time,
                    )
                } else {
                    conversation.title
                }
            Text(title, Modifier.semantics { heading() }, textAlign = TextAlign.Center, style = MaterialTheme.typography.headlineSmall)
            Text(
                if (boss) conversation.title else conversationTitle(conversation),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        if (boss && !result.passed) {
            Box(Modifier.padding(top = 24.dp)) {
                if (conversation.locked) {
                    ChallengeCallGate(onSubscribe)
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            painterResource(R.drawable.ic_replay),
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(stringResource(R.string.conversation_try_again_later), style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}

/** A star for finishing, one for getting every goal across and one without Help, so its label says which ones it has. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Stars(
    conversation: LanguageConversation,
    result: LanguageConversationResult,
) {
    val locale = currentLocale()
    val total = conversation.objectives.size
    val met = conversation.objectives.count { it.met }
    val allMet = total > 0 && met >= total
    val stars = result.stars.toInt()
    val earnedLabel = stringResource(R.string.conversation_star_earned)
    val notEarnedLabel = stringResource(R.string.conversation_star_not_earned)
    val listLabel = pluralStringResource(R.plurals.conversation_stars, stars, stars)
    val earned =
        listOf(
            stringResource(R.string.conversation_star_finished) to (stars > 0),
            pluralStringResource(
                R.plurals.conversation_star_goals_met,
                met,
                met,
                formatNumber(total.toDouble(), locale),
            ) to
                allMet,
            stringResource(R.string.conversation_star_no_help) to (stars - 1 - (if (allMet) 1 else 0) > 0),
        )

    // A label keeps its width and the stars wrap to another row at large text, so no word breaks mid-way.
    FlowRow(
        Modifier.semantics { contentDescription = listLabel },
        horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        earned.forEach { (label, has) ->
            Column(
                Modifier.widthIn(min = STAR_WIDTH).semantics(mergeDescendants = true) {
                    contentDescription = "$label, ${if (has) earnedLabel else notEarnedLabel}"
                },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Star(has)
                WholeWordsText(
                    label,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

/**
 * An earned star in success's color, settling once where the result celebrates; one not earned stays a pale star with a
 * faint outline, as main draws it.
 */
@Composable
private fun Star(earned: Boolean) {
    val plays = celebrates() && earned
    val scale = remember { Animatable(if (plays) SETTLE_FROM else 1f) }
    LaunchedEffect(plays) { if (plays) scale.animateTo(1f, tween(SETTLE_MILLIS, easing = ZoonkMotion.EaseOut)) }
    val size =
        Modifier.size(STAR_SIZE).graphicsLayer {
            scaleX = scale.value
            scaleY = scale.value
        }
    CallStar(earned, size)
}

@Composable
internal fun CallStar(
    earned: Boolean,
    modifier: Modifier,
) {
    Box {
        Icon(
            painterResource(R.drawable.ic_star_filled),
            contentDescription = null,
            modifier = modifier,
            tint = if (earned) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.surfaceVariant,
        )
        if (!earned) {
            Icon(
                painterResource(R.drawable.ic_star_outline),
                contentDescription = null,
                modifier = modifier,
                tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = UNEARNED_OUTLINE_ALPHA),
            )
        }
    }
}

/** Main's `EarnedStep`: the Brain Power the call earned, large, counting up, with its name under it. */
@Composable
private fun EarnedStep(brainPower: Long) {
    Column(
        Modifier.fillMaxWidth().padding(vertical = 48.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        BrainPowerCount(brainPower, MaterialTheme.typography.displayLarge.copy(fontSize = 72.sp, lineHeight = 72.sp))
        Text(
            stringResource(R.string.conversation_brain_power),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineSmall,
        )
    }
}

@Composable
private fun WentWellStep(
    feedback: LanguageCallFeedback?,
    language: String,
    met: List<String>,
) {
    StepTitle(stringResource(R.string.conversation_went_well))
    if (met.isNotEmpty()) {
        Column {
            met.forEachIndexed { index, label ->
                if (index > 0) HorizontalDivider()
                ChecklistRow(inLanguage(label, language), done = true)
            }
        }
    }
    val phrases = feedback?.wentWell.orEmpty()
    if (phrases.isNotEmpty()) {
        Column {
            SectionTitle(stringResource(R.string.conversation_said_well))
            phrases.forEachIndexed { index, phrase ->
                if (index > 0) HorizontalDivider()
                Text(inLanguage("“$phrase”", language), Modifier.padding(vertical = 10.dp), style = MaterialTheme.typography.titleSmall)
            }
        }
    }
}

@Composable
private fun ImproveStep(
    feedback: LanguageCallFeedback?,
    language: String,
    missed: List<String>,
    speech: SpeechPlayer,
) {
    StepTitle(stringResource(R.string.conversation_to_improve))
    feedback?.improve?.let { improve ->
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            androidx.compose.material3.OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp)) {
                    Text(stringResource(R.string.conversation_you_said_label), style = MaterialTheme.typography.labelMedium)
                    Text(inLanguage(improve.said, language), color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                HorizontalDivider()
                Row(
                    Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.conversation_better), style = MaterialTheme.typography.labelMedium)
                        Text(inLanguage(improve.better, language), style = MaterialTheme.typography.titleMedium)
                    }
                    SpeakButton(speech, language, improve.better, personal = true)
                }
            }
            Text(improve.why, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
    }
    if (missed.isNotEmpty()) {
        Column {
            SectionTitle(stringResource(R.string.conversation_still_to_get_across))
            missed.forEachIndexed { index, label ->
                if (index > 0) HorizontalDivider()
                ChecklistRow(inLanguage(label, language), done = false)
            }
        }
    }
    val pronunciation = feedback?.pronunciation.orEmpty()
    if (pronunciation.isNotEmpty()) {
        Column {
            SectionTitle(stringResource(R.string.conversation_words_to_practice))
            pronunciation.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                            Text(inLanguage(item.word, language), style = MaterialTheme.typography.titleSmall)
                            Text(
                                item.respelling,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodySmall.copy(fontFamily = GeistMono),
                            )
                        }
                        RichInlineText(
                            item.tip,
                            style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
                        )
                    }
                    SpeakButton(speech, language, item.word)
                }
            }
        }
    }
}

@Composable
internal fun SpeakButton(
    speech: SpeechPlayer,
    language: String,
    text: String,
    personal: Boolean = false,
) {
    val audio = rememberSpokenAudio(speech, language)
    val label = speechActionLabel(audio.state, stringResource(R.string.conversation_listen_to, text))
    OutlinedIconButton(
        onClick = { if (audio.isBusy) audio.cancel() else audio.speak(listOf(SpokenText(text, personal = personal))) },
        modifier = Modifier.semantics { contentDescription = label },
    ) {
        SpeechStatusIcon(audio.state) {
            Icon(painterResource(R.drawable.ic_volume_up), contentDescription = null, modifier = Modifier.size(buttonIconSize()))
        }
    }
}

@Composable
private fun StepTitle(text: String) {
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall)
}

private const val SETTLE_FROM = 0.6f
private const val SETTLE_MILLIS = 400

/** Main's `size-14` star in a `w-24` column. */
private val STAR_SIZE = 56.dp
private val STAR_WIDTH = 96.dp
private const val UNEARNED_OUTLINE_ALPHA = 0.3f
