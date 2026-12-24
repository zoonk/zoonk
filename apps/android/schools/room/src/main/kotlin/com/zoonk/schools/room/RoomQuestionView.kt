package com.zoonk.schools.room

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.zoonk.android.feature.questions.ItemLine
import com.zoonk.android.feature.questions.ItemText
import com.zoonk.android.feature.questions.QuestionTitle
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.Meter
import com.zoonk.android.ui.components.PictureFrame
import com.zoonk.android.ui.components.PrivatePicture
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.schools.R
import com.zoonk.schools.api.models.RoomQuestion
import com.zoonk.schools.paper.CardAnswer

/** Each choice's words. True or false has the app's own. */
@Composable
internal fun RoomQuestion.choiceWords(): List<String> =
    if (isTrueFalse) listOf(stringResource(R.string.school_room_true), stringResource(R.string.school_room_false)) else options.orEmpty()

internal fun letterOf(choice: Int) =
    CardAnswer.entries
        .getOrNull(choice)
        ?.name
        .orEmpty()

/**
 * One question on the teacher's phone, in the words to write on a chalkboard or read out. [bars] are what the room said, once it's
 * shown, and [count] is where the hands of each choice are counted before that.
 */
@Composable
internal fun RoomQuestionView(
    question: RoomQuestion,
    bars: List<Int>?,
    count: (@Composable (choice: Int) -> Unit)? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        question.context?.let { ItemText(it, style = MaterialTheme.zoonkType.passage) }
        question.image?.let {
            Box(Modifier.fillMaxWidth(), Alignment.Center) { PrivatePicture(it.url, it.alt, it.width, it.height, PictureFrame.Hero) }
        }
        QuestionTitle(question.question)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            question.choiceWords().forEachIndexed { index, words ->
                Choice(letterOf(index), words, isRight = bars != null && index == question.right.toInt(), bars, index, count)
            }
        }
        if (bars != null) {
            question.reason?.let {
                ItemText(it, style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
            }
        }
    }
}

@Composable
private fun Choice(
    letter: String,
    words: String,
    isRight: Boolean,
    bars: List<Int>?,
    index: Int,
    count: (@Composable (choice: Int) -> Unit)?,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val right = stringResource(R.string.school_room_right)
    val marked = if (isRight) Modifier.border(2.dp, MaterialTheme.colorScheme.tertiary, shape) else Modifier
    Surface(
        marked.fillMaxWidth().semantics(mergeDescendants = bars != null) { if (isRight) stateDescription = right },
        shape,
        MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 12.dp), Arrangement.spacedBy(8.dp)) {
            Row(Modifier.heightIn(min = 32.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
                Text(letter, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleMedium)
                ItemLine(words, Modifier.weight(1f), MaterialTheme.typography.titleMedium)
                if (isRight) DoneMark()
                if (bars == null) count?.invoke(index)
            }
            bars?.let { CountBar(it[index], it.max(), isRight) }
        }
    }
}

/** How many chose one, against the choice most chose. */
@Composable
internal fun CountBar(
    count: Int,
    most: Int,
    isRight: Boolean,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    Row(modifier, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        Meter(
            count.toFloat() / most.coerceAtLeast(1),
            Modifier.weight(1f),
            if (isRight) colors.tertiary else colors.onSurface.copy(alpha = 0.45f),
        )
        Box(Modifier.widthIn(min = 24.dp), Alignment.CenterEnd) { Text(count.toString(), style = MaterialTheme.zoonkType.data) }
    }
}
