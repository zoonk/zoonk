package com.zoonk.schools.classes.paths

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechStatusIcon
import com.zoonk.android.feature.audio.SpokenText
import com.zoonk.android.feature.audio.buttonIconSize
import com.zoonk.android.feature.audio.rememberSpokenAudio
import com.zoonk.android.feature.audio.speechActionLabel
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.ItemSupport
import com.zoonk.android.feature.questions.TrueFalseWords
import com.zoonk.android.feature.questions.trueFalseLabel
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.OutlinedIconButton
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PictureShape
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.QuestionWithAnswer
import com.zoonk.schools.ui.DidNotLoad
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

/** What a practice asks, as its teacher reads it before giving it: every answer, with the right one marked. */
@Composable
internal fun PracticeQuestions(
    classSubjectId: String,
    itemIds: List<String>,
    app: SchoolsContainer,
) {
    val read = remember(classSubjectId, itemIds) { app.paths.questions(classSubjectId, itemIds) }
    val state by read.collectShown()
    val scope = rememberCoroutineScope()
    Column(Modifier.padding(start = LIST_ITEM_INSET, end = LIST_ITEM_INSET, bottom = 12.dp)) {
        when (val shown = state) {
            is LoadState.Loaded -> {
                shown.value.forEachIndexed { index, question ->
                    if (index > 0) ListDivider(Modifier.bleed(LIST_ITEM_INSET))
                    Asked(index + 1, question, app.speech)
                }
            }

            is LoadState.Failed -> {
                DidNotLoad(onRetry = { scope.launch { read.refresh() } })
            }

            else -> {
                PageLoading()
            }
        }
    }
}

@Composable
private fun Asked(
    number: Int,
    question: QuestionWithAnswer,
    speech: SpeechPlayer,
) = Row(Modifier.padding(vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
    Text(
        formatNumber(number.toDouble(), currentLocale()),
        Modifier.widthIn(min = 20.dp).clearAndSetSemantics {},
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.zoonkType.data,
    )
    Column(Modifier.weight(1f), Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            ItemLine(question.text, Modifier.weight(1f), MaterialTheme.typography.titleSmall)
            question.audioUrl?.let { HearButton(it, question.language, speech) }
        }
        val support = question.support
        // What a child hears about is drawn wide, and what they touch square.
        val shape = if (question.audioUrl == null) PictureShape.Portrait else PictureShape.Landscape
        ItemSupport(support.context, support.image, support.visual, shape = shape)
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            question.choices.forEachIndexed { place, choice -> ChoiceLine(place, choice) }
        }
    }
}

/** Says a question as a child who doesn't read yet hears it. */
@Composable
private fun HearButton(
    audioUrl: String,
    language: String,
    speech: SpeechPlayer,
) {
    val audio = rememberSpokenAudio(speech, language)
    val said = speechActionLabel(audio.state, stringResource(ZoonkR.string.player_listen))
    OutlinedIconButton(
        { if (audio.isBusy) audio.cancel() else audio.speak(listOf(SpokenText(null, audioUrl))) },
        Modifier.semantics { contentDescription = said },
    ) {
        SpeechStatusIcon(audio.state) { Icon(painterResource(ZoonkR.drawable.ic_volume_up), null, Modifier.size(buttonIconSize())) }
    }
}

@Composable
private fun ChoiceLine(
    place: Int,
    choice: QuestionWithAnswer.Choice,
) {
    val colors = MaterialTheme.colorScheme
    Row(
        Modifier.semantics(mergeDescendants = true) {},
        Arrangement.spacedBy(8.dp),
        if (choice.picture == null) Alignment.Top else Alignment.CenterVertically,
    ) {
        val mark = 20.dp * glyphScale()
        Box(Modifier.size(mark), Alignment.Center) {
            if (choice.isRight) {
                Icon(painterResource(ZoonkR.drawable.ic_check), stringResource(R.string.school_path_answer_right), tint = colors.tertiary)
            }
        }
        // Its name is beside it.
        choice.picture?.let {
            Box(Modifier.size(64.dp), Alignment.Center) {
                PrivatePicture(it.url, null, it.width, it.height, PictureFrame.Question, shape = PictureShape.Square)
            }
        }
        ItemLine(
            choice.text ?: trueFalseLabel(place == 0, TrueFalseWords.TrueFalse),
            Modifier.weight(1f),
            MaterialTheme.typography.bodyMedium.copy(
                color = if (choice.isRight) colors.onSurface else colors.onSurfaceVariant,
                fontWeight = if (choice.isRight) FontWeight.Medium else null,
            ),
        )
    }
}
