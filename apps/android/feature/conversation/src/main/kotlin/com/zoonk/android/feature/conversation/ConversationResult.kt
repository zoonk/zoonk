package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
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
import com.zoonk.android.feature.result.ResultStep
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.ui.components.BrainPowerCount
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.api.models.LanguageCallFeedback
import com.zoonk.api.models.LanguageCallFeedbackCorrectionsInner
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationResult
import com.zoonk.api.models.LanguageConversationResultFeedback

@Composable
internal fun ConversationResult(
    conversation: LanguageConversation,
    result: LanguageConversationResult,
    speech: SpeechPlayer,
    onContinue: () -> Unit,
    onClose: () -> Unit,
    ask: (@Composable () -> Unit)?,
    actions: ResultActions,
    page: StoryOpening? = null,
) {
    val feedback = (result.feedback as? LanguageConversationResultFeedback.LanguageCallFeedbackValue)?.value
    val language = conversation.targetLanguage
    val review = stringResource(R.string.conversation_review)
    val steps =
        buildList {
            add(ResultStep("finished", centered = true) { FinishedStep(feedback?.communication ?: conversation.title) })
            if (feedback != null &&
                (feedback.corrections.isNotEmpty() || feedback.pronunciation.isNotEmpty() || !feedback.strength.isNullOrBlank())
            ) {
                add(ResultStep("review", title = review) { ReviewStep(feedback, language, speech) })
            }
            if (result.brainPower > 0) add(ResultStep("earned", centered = true) { EarnedStep(result.brainPower) })
        }

    CallResultSteps(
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

@Composable
private fun FinishedStep(communication: String) {
    Column(Modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        DoneMark(Modifier.size(80.dp))
        StepTitle(stringResource(R.string.conversation_call_ended), Modifier.padding(top = 32.dp), textAlign = TextAlign.Center)
        Text(
            communication,
            Modifier.padding(top = 8.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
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
private fun CorrectionRow(
    correction: LanguageCallFeedbackCorrectionsInner,
    first: Boolean,
    language: String,
    speech: SpeechPlayer,
) {
    val occurrences = correction.occurrences
    val example = occurrences.firstOrNull() ?: return
    var expanded by rememberSaveable { mutableStateOf(first) }
    ListRow(
        headline = {
            if (expanded) {
                Text(correction.why, style = MaterialTheme.typography.bodyMedium)
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        inLanguage(example.said, language),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(inLanguage(example.better, language))
                }
            }
        },
        modifier = Modifier.bleed(LIST_ITEM_INSET),
        expanded = expanded,
        onClick = { expanded = !expanded },
        meta =
            if (occurrences.size > 1) {
                { Text("×${formatNumber(occurrences.size.toDouble(), currentLocale())}") }
            } else {
                null
            },
    )
    if (!expanded) return
    Column(Modifier.padding(bottom = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        occurrences.forEach { occurrence ->
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(horizontal = 16.dp, vertical = 10.dp)) {
                    Text(
                        stringResource(R.string.conversation_you_said_label),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(inLanguage(occurrence.said, language))
                }
                HorizontalDivider()
                Row(
                    Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            stringResource(R.string.conversation_better),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(inLanguage(occurrence.better, language), style = MaterialTheme.typography.titleMedium)
                    }
                    SpeakButton(speech, language, occurrence.better, personal = true)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ReviewStep(
    feedback: LanguageCallFeedback,
    language: String,
    speech: SpeechPlayer,
) {
    StepTitle(stringResource(R.string.conversation_review))
    if (feedback.corrections.isNotEmpty()) {
        Column {
            feedback.corrections.forEachIndexed { index, correction ->
                if (index > 0) HorizontalDivider()
                CorrectionRow(correction, index == 0, language, speech)
            }
        }
    } else {
        feedback.strength?.takeIf { it.isNotBlank() }?.let { strength ->
            Column {
                SectionTitle(stringResource(R.string.conversation_went_well))
                Text(inLanguage("“$strength”", language), style = MaterialTheme.typography.titleSmall)
            }
        }
    }
    val pronunciation = feedback.pronunciation
    if (pronunciation.isNotEmpty()) {
        Column {
            SectionTitle(stringResource(R.string.conversation_words_to_practice))
            pronunciation.forEachIndexed { index, item ->
                if (index > 0) HorizontalDivider()
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), itemVerticalAlignment = Alignment.Bottom) {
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
