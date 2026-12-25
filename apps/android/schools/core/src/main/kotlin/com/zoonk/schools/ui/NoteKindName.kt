package com.zoonk.schools.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.zoonk.schools.R
import com.zoonk.schools.api.models.SeeClassOutputNoteKindsInner

/** What a note says happened: the school's own words, or ours. */
@Composable
fun SeeClassOutputNoteKindsInner.shownName(): String =
    name ?: when (key) {
        "goodToKnow" -> stringResource(R.string.school_note_good_to_know)
        "helped" -> stringResource(R.string.school_note_helped)
        "hurtSomeone" -> stringResource(R.string.school_note_hurt)
        "leftTheRoom" -> stringResource(R.string.school_note_left_room)
        "onThePhone" -> stringResource(R.string.school_note_phone)
        "talkedWithFamily" -> stringResource(R.string.school_note_talked)
        "workedHard" -> stringResource(R.string.school_note_worked_hard)
        else -> key
    }
