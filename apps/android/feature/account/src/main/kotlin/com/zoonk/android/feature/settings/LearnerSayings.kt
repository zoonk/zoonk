package com.zoonk.android.feature.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.profile.SAYING_LIMIT
import com.zoonk.android.feature.profile.SayingsStore
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import java.util.UUID

/** The sentence being written, as it was; one without an [id] is new. */
@Serializable
internal data class SayingEdit(
    val id: String?,
    val text: String,
)

internal class SayingsViewModel(
    private val store: SayingsStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val page = Visit()
    val sheet = page.opening()
    val removedFailed = page.outcome<Unit>()
    val saved = sheet.outcome<Boolean>()
    var saving by mutableStateOf(false)
        private set

    private var savedEdit by handle.saved<SayingEdit?> { null }

    /** The sentence whose sheet is open, kept through a reclaimed process. */
    var editing by mutableStateOf(savedEdit)
        private set

    fun edit(edit: SayingEdit?) {
        if (saving) return
        editing = edit
        savedEdit = edit
    }

    fun save(text: String) {
        if (saving) return
        val id = editing?.id?.let(UUID::fromString)
        val started = sheet.number
        saving = true
        viewModelScope.launch {
            val result = store.save(id, text)
            saving = false
            if (result != MutationResult.Obsolete) saved.send(started, result is MutationResult.Done)
        }
    }

    fun remove(id: UUID) {
        if (saving) return
        val started = page.number
        saving = true
        viewModelScope.launch {
            if (store.remove(id) is MutationResult.Failed) removedFailed.send(started, Unit)
            saving = false
        }
    }
}

/** Says when a sentence couldn't be removed or saved, and holds the sheet of the one being written. */
@Composable
internal fun SayingChanges(
    app: AppContainer,
    screen: SayingsViewModel,
) {
    VisitOf(screen.page)
    ActOn(screen.removedFailed) { app.snackbars.show(R.string.settings_preferences_save_failed) }
    val edit = screen.editing ?: return
    VisitOf(screen.sheet)
    ActOn(screen.saved) { if (it) screen.edit(null) else app.snackbars.show(R.string.settings_preferences_save_failed) }
    EditTextSheet(
        title = stringResource(if (edit.id == null) R.string.profile_questions_support_title else R.string.settings_edit_saying),
        label = stringResource(R.string.settings_how_you_learn),
        value = edit.text,
        maxLength = SAYING_LIMIT,
        saving = screen.saving,
        onDismiss = { screen.edit(null) },
        onSave = screen::save,
        placeholder = if (edit.id == null) stringResource(R.string.settings_saying_example) else null,
    )
}

internal const val MAX_SAYINGS = 30
