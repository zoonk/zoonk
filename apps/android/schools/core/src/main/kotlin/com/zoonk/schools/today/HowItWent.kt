package com.zoonk.schools.today

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.SelectionChip
import com.zoonk.android.ui.components.SelectionChips
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.schools.R
import com.zoonk.schools.api.models.ListTodayOutputMeetingsInner
import com.zoonk.schools.data.HowItWent
import com.zoonk.schools.files.AddFile
import com.zoonk.schools.files.rememberFilePicker
import com.zoonk.schools.ui.BOARD_TILE
import com.zoonk.schools.ui.BoardTiles
import com.zoonk.schools.ui.RemoveTile
import com.zoonk.android.R as ZoonkR

private const val MOST_WORDS = 1000

/** One line for the class diary, in the last minutes of the class. [takesPhotos]: somebody who was away would see the board. */
@Composable
fun HowItWentSheet(
    meeting: ListTodayOutputMeetingsInner,
    model: HowItWentViewModel,
    takesPhotos: Boolean,
    onClose: () -> Unit,
) {
    var picked by rememberSaveable { mutableStateOf(HowItWent.Taught) }
    val note = rememberTextFieldState()
    val hasBoard = takesPhotos && picked != HowItWent.Skipped
    VisitOf(model.visit)
    ActOn(model.saved) { onClose() }

    val planned = meeting.plans.isNotEmpty()
    TitledSheet(
        if (planned) stringResource(R.string.school_today_finish) else stringResource(R.string.school_today_did_have, meeting.className),
        onDismiss = onClose,
        footer = {
            val trouble =
                when {
                    model.hasFailed -> R.string.school_not_saved
                    model.isUnusable -> R.string.school_today_photo_unusable
                    else -> null
                }
            if (trouble != null) {
                Text(
                    stringResource(trouble),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            Button(
                onClick = { model.save(meeting, picked, note.text.toString().trim(), hasBoard) },
                Modifier.fillMaxWidth(),
                busy = model.isSaving,
                size = ButtonSize.Large,
            ) { Text(stringResource(R.string.school_note_save)) }
        },
    ) {
        SelectionChips {
            Choice(R.string.school_today_yes, HowItWent.Taught, picked) { picked = it }
            if (planned) Choice(R.string.school_today_partial, HowItWent.Started, picked) { picked = it }
            Choice(if (planned) R.string.school_today_did_not_meet else R.string.school_today_no, HowItWent.Skipped, picked) { picked = it }
        }
        val next = stringResource(R.string.school_today_for_next)
        OutlinedTextField(
            note,
            Modifier.fillMaxWidth().semantics { contentDescription = next },
            placeholder = { Text(next) },
            maxLength = MOST_WORDS,
        )
        if (hasBoard) PickPhotos(model)
    }
}

/** The camera, then what it took, none of it sent yet. */
@Composable
private fun PickPhotos(model: HowItWentViewModel) {
    val picker = rememberFilePicker(model::add)
    BoardTiles { tile ->
        model.photos.forEachIndexed { index, photo ->
            key(photo.id) {
                val label = stringResource(R.string.school_work_photo, index + 1)
                Box(tile) {
                    AsyncImage(photo.file.bytes, label, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                    if (!photo.hasLeft) RemoveTile(label, Modifier.align(Alignment.TopEnd)) { model.remove(photo) }
                }
            }
        }
        if (model.photos.size < MOST_PHOTOS) {
            AddFile(picker) { open ->
                val add = stringResource(R.string.school_work_add_photo)
                Box(
                    tile
                        .dashedBorder(1.dp, MaterialTheme.colorScheme.outline, BOARD_TILE)
                        .clickable(role = Role.Button, onClick = open)
                        .semantics { contentDescription = add },
                    Alignment.Center,
                ) { MarkIcon(ZoonkR.drawable.ic_photo_camera, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
        }
    }
}

@Composable
private fun Choice(
    words: Int,
    way: HowItWent,
    picked: HowItWent,
    onPick: (HowItWent) -> Unit,
) = SelectionChip(stringResource(words), selected = way == picked, onClick = { onPick(way) })
