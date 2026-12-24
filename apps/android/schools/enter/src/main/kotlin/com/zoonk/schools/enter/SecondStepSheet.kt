package com.zoonk.schools.enter

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.schools.R
import com.zoonk.schools.data.SecondStep
import com.zoonk.schools.data.WaysIn
import com.zoonk.schools.data.isTooManyTries
import com.zoonk.schools.data.reason
import com.zoonk.schools.ui.CodeBoxes
import com.zoonk.schools.ui.CodeKind
import kotlinx.coroutines.launch
import com.zoonk.android.R as ZoonkR

class SecondStepViewModel(
    private val waysIn: WaysIn,
    private val secondStep: SecondStep,
    private val session: AuthenticatedSession,
) : ViewModel() {
    val code = TextFieldState()
    var sentTo by mutableStateOf<String?>(null)
        private set
    var problem by mutableStateOf<EnterProblem?>(null)
        private set
    var isBusy by mutableStateOf(false)
        private set

    init {
        send()
    }

    fun send() =
        ask {
            sentTo = waysIn.secondStepCode(session)
            code.clearText()
        }

    fun check(typed: String) {
        code.clearText()
        ask {
            waysIn.proveSecondStep(session, typed)
            secondStep.settle(passed = true)
        }
    }

    fun close() = secondStep.settle(passed = false)

    private fun ask(request: suspend () -> Unit) {
        if (isBusy) return
        isBusy = true
        problem = null
        viewModelScope.launch {
            try {
                request()
            } catch (e: ApiException) {
                problem =
                    when {
                        e.isTooManyTries -> EnterProblem.TooMany
                        e.reason == "wrong" -> EnterProblem.Wrong
                        e.reason == "gone" -> EnterProblem.Gone
                        else -> EnterProblem.Failed
                    }
            } finally {
                isBusy = false
            }
        }
    }
}

/** One question over the screen: the six digits we emailed. */
@Composable
fun SecondStepSheet(
    waysIn: WaysIn,
    secondStep: SecondStep,
    session: AuthenticatedSession,
) {
    val model = viewModel(key = "second-step") { SecondStepViewModel(waysIn, secondStep, session) }
    val sentTo = model.sentTo
    val problem = model.problem?.let { codeProblem(it) }

    TitledSheet(
        title = stringResource(R.string.school_enter_confirm_title),
        onDismiss = model::close,
        line = sentTo?.let { stringResource(R.string.school_enter_confirm_sent, it) },
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
            if (sentTo != null && model.problem != EnterProblem.Gone && model.problem != EnterProblem.TooMany) {
                CodeBoxes(
                    model.code,
                    CodeKind.Digits,
                    stringResource(R.string.school_enter_confirm_code),
                    onFull = model::check,
                    problem = problem,
                    busy = model.isBusy,
                )
            }
            problem?.let {
                Text(
                    it,
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            when {
                model.problem == EnterProblem.TooMany -> {}

                sentTo == null && problem == null -> {
                    PageLoading(Modifier.padding(vertical = 24.dp))
                }

                sentTo == null -> {
                    Button(onClick = model::send, busy = model.isBusy) { Text(stringResource(ZoonkR.string.load_failed_try_again)) }
                }

                else -> {
                    TextButton(onClick = model::send, enabled = !model.isBusy) { Text(stringResource(R.string.school_enter_send_new_code)) }
                }
            }
        }
    }
}
