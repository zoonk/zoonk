package com.zoonk.schools.student.buddy

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyPicker
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.characters.customBuddyName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.schools.api.models.StudentBuddy
import com.zoonk.schools.app.SchoolsContainer
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.StudentStore
import com.zoonk.schools.ui.look
import com.zoonk.schools.ui.schoolLook
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

internal class BuddyViewModel(
    private val students: StudentStore,
    private val sessions: SchoolSessions,
) : ViewModel() {
    val visit = Visit()
    val saved = visit.outcome<Unit>()
    private val failure = visit.outcome<Unit>()

    var isSaving by mutableStateOf(false)
        private set
    val hasFailed get() = failure.value != null

    fun save(buddy: StudentBuddy) {
        if (isSaving) return
        val asked = visit.number
        isSaving = true
        failure.clear()
        viewModelScope.launch {
            when (students.pickBuddy(buddy)) {
                is MutationResult.Done -> {
                    // Theirs stands on every page, which draw who the school says they are.
                    sessions.reread()
                    saved.send(asked, Unit)
                }

                is MutationResult.Failed -> {
                    failure.send(asked, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            isSaving = false
        }
    }
}

/** The shared picker, with nothing to earn in it. It stays open until the choice is saved. */
@Composable
fun BuddySheet(
    app: SchoolsContainer,
    onClose: () -> Unit,
) {
    val model = viewModel { BuddyViewModel(app.students, app.sessions) }
    VisitOf(model.visit)
    ActOn(model.saved) { onClose() }
    val buddy = ownBuddy()
    val first = buddy?.look?.kind ?: BuddyKind.Zu
    var kind by rememberSaveable { mutableStateOf(first) }
    val name = rememberTextFieldState(buddyName(first, buddy?.name))
    val custom = customBuddyName(kind, name.text)

    TitledSheet(
        title = stringResource(ZoonkR.string.settings_preferences_buddy),
        onDismiss = onClose,
        footer = {
            if (model.hasFailed) InlineFailure(stringResource(ZoonkR.string.suggestion_save_failed))
            Button(
                onClick = {
                    StudentBuddy.Kind.entries
                        .firstOrNull { it.value == kind.key }
                        ?.let { model.save(StudentBuddy(it, custom)) }
                },
                modifier = Modifier.fillMaxWidth(),
                busy = model.isSaving,
                size = ButtonSize.Large,
            ) { Text(stringResource(ZoonkR.string.settings_save)) }
        },
    ) {
        BuddyPicker(kind, name, onSelect = { kind = it }, look = schoolLook(kind))
    }
}
