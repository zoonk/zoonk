package com.zoonk.android.feature.activities.music

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivityResultMark
import com.zoonk.android.feature.activities.sorting.dashedOutline
import com.zoonk.android.ui.components.AnswerResult
import com.zoonk.android.ui.components.answerTone
import com.zoonk.android.ui.theme.ZoonkRadius

/**
 * Main's `NoteSlots`: the notes of a tune, in order, as many places as it has, filled as the learner plays. Tapping a note takes it
 * out, and the next one played goes there. [resultOf] marks each once the tune was played.
 */
@Composable
internal fun NoteSlots(
    notes: List<Int?>,
    enabled: Boolean,
    resultOf: (Int) -> AnswerResult?,
    nameOf: (Int) -> String,
    spokenNameOf: (Int) -> String,
    onRemove: (Int) -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val label = stringResource(R.string.activities_music_your_notes)
    FlowRow(
        Modifier.fillMaxWidth().semantics {
            contentDescription = label
            isTraversalGroup = true
        },
        horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        notes.forEachIndexed { index, note ->
            val place = Modifier.defaultMinSize(52.dp, 48.dp)
            if (note == null) {
                val empty = stringResource(R.string.activities_music_empty)
                Box(place.dashedOutline(colors.outline).semantics { contentDescription = empty })
                return@forEachIndexed
            }
            val result = resultOf(index)
            val tone = answerTone(picked = false, result = result)
            val takeOut = stringResource(R.string.activities_music_take_out, spokenNameOf(note))
            Row(
                place
                    .clip(shape)
                    .background(tone.container)
                    .border(tone.border, shape)
                    .clickable(enabled = enabled, role = Role.Button) { onRemove(index) }
                    .semantics { contentDescription = takeOut }
                    .padding(horizontal = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(nameOf(note), style = MaterialTheme.typography.labelLarge)
                result?.let { ActivityResultMark(it) }
            }
        }
    }
}
