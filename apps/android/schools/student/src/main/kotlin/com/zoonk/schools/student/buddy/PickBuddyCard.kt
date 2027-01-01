package com.zoonk.schools.student.buddy

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.schools.R
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.ui.Door
import com.zoonk.schools.ui.schoolLook

/** On a student's Today until they pick one, and never again. */
@Composable
internal fun PickBuddyCard(app: SchoolsContainer) {
    var isPicking by rememberSaveable { mutableStateOf(false) }
    Door(stringResource(R.string.school_buddy_choose), art = { size ->
        Row(horizontalArrangement = Arrangement.spacedBy((-2).dp), verticalAlignment = Alignment.Bottom) {
            BuddyKind.entries.forEach { StandingBuddy(schoolLook(it), size * 0.26f) }
        }
    }) { isPicking = true }
    if (isPicking) BuddySheet(app, onClose = { isPicking = false })
}
