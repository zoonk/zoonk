package com.zoonk.android.app.shell

import androidx.compose.runtime.Composable
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.Visit
import com.zoonk.android.navigation.AppRoute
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
    val model = rememberGoalSelectionModel(app, key)
    return { model.select(it.id) }
}

@Composable
fun rememberGoalSelectionModel(
    app: AppContainer,
    key: String?,
): GoalSelectionViewModel {
    val model = viewModel(key = key) { GoalSelectionViewModel(app.sessions, app::switchGoal) }
    VisitOf(model.visit)
    ActOn(model.failed) { app.snackbars.show(R.string.goal_switcher_failed) }
    return model
}

class GoalSelectionViewModel(
    private val sessions: SessionSource,
    private val switchGoal: suspend (UUID) -> Boolean?,
) : ViewModel() {
    val visit = Visit()
    val failed = visit.outcome<Unit>()

    val selected = visit.outcome<Destination>()

    data class Destination(
        val goalId: UUID,
        val route: AppRoute,
    )

    fun select(
        goalId: UUID,
        then: AppRoute? = null,
    ) {
        val session = sessions.current
        val asked = visit.number
        viewModelScope.launch {
            val saved = switchGoal(goalId) ?: return@launch
            if (sessions.current != session) return@launch
            if (!saved) {
                failed.send(asked, Unit)
            } else if (then != null) {
                selected.send(asked, Destination(goalId, then))
            }
        }
    }
}
