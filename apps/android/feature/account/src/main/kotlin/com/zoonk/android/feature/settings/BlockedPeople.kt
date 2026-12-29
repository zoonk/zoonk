package com.zoonk.android.feature.settings

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.people.PeopleStore
import com.zoonk.android.feature.people.PersonPhoto
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.companyMarkSize
import kotlinx.coroutines.launch

class BlockedPeopleViewModel(
    private val people: PeopleStore,
) : ViewModel() {
    val visit = Visit()

    /** Somebody is still blocked: it didn't save on this visit. */
    val failed = visit.outcome<Unit>()

    var unblocking by mutableStateOf<String?>(null)
        private set

    fun unblock(username: String) {
        if (unblocking != null) return
        unblocking = username
        val started = visit.number
        viewModelScope.launch {
            val result = people.block(username, blocks = false)
            unblocking = null
            if (result is MutationResult.Failed) failed.send(started, Unit)
        }
    }
}

/** Main's "Blocked people" in Privacy, the only place that still names whoever they blocked. Nothing shows without one. */
@Composable
internal fun BlockedPeople(app: AppContainer) {
    val state by app.people.blocked.collectShown()
    val blocked = viewModel { BlockedPeopleViewModel(app.people) }
    VisitOf(blocked.visit)
    ActOn(blocked.failed) { app.snackbars.show(R.string.people_save_failed) }
    val people = state.value ?: return

    SettingsSection(stringResource(R.string.people_blocked_people)) {
        people.forEach { person ->
            val spoken = stringResource(R.string.people_unblock_named, person.name)
            ActionRow(person.name, mark = { PersonPhoto(person.name, person.photoUrl, companyMarkSize()) }) {
                OutlinedButton(
                    onClick = { blocked.unblock(person.username) },
                    modifier = Modifier.semantics { contentDescription = spoken },
                    busy = blocked.unblocking == person.username,
                    size = ButtonSize.Small,
                ) { Text(stringResource(R.string.people_unblock), Modifier.clearAndSetSemantics {}) }
            }
        }
    }
}
