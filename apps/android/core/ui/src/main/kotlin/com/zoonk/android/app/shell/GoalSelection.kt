package com.zoonk.android.app.shell

import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.launch
import java.util.UUID

@Composable
fun rememberGoalSelection(
    app: AppContainer,
    key: String? = null,
): (LearnerSummaryGoal) -> Unit {
    val model = viewModel(key = key) { GoalSelectionViewModel(app.sessions, app::switchGoal) }
    VisitOf(model.visit)
    ActOn(model.failed) { app.snackbars.show(R.string.goal_switcher_failed) }
    return { model.select(it.id) }
}

class GoalSelectionViewModel(
    private val sessions: SessionSource,
    private val switchGoal: suspend (UUID) -> Boolean?,
) : ViewModel() {
    val visit = Visit()
    val failed = visit.outcome<Unit>()

    fun select(goalId: UUID) {
        val session = sessions.current
        val asked = visit.number
        viewModelScope.launch {
            if (switchGoal(goalId) == false && sessions.current == session) failed.send(asked, Unit)
        }
    }
}
