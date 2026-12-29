package com.zoonk.android.feature.people

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.relocation.bringIntoView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.feature.account.VERIFICATION_CODE_LENGTH
import com.zoonk.android.feature.account.VerificationCodeInput
import com.zoonk.android.ui.components.ButtonEdge
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.markSize
import com.zoonk.api.models.OwnRole
import com.zoonk.api.models.WorkEmailProofInput
import kotlinx.coroutines.launch
import java.util.UUID

/** Proving a job with a work email: an address, then the code it got. */
@OptIn(SavedStateHandleSaveableApi::class)
internal class RoleProofViewModel(
    private val roleId: UUID,
    private val store: OwnPageStore,
    handle: SavedStateHandle,
) : ViewModel() {
    val email = handle.saveable(key = "email", saver = TextFieldState.Saver) { TextFieldState() }
    val code = handle.saveable(key = "code", saver = TextFieldState.Saver) { TextFieldState() }

    /** The address the code went to, and that code's own id. */
    var sentTo by handle.saveable(key = "sentTo") { mutableStateOf<String?>(null) }
        private set
    private var codeId by handle.saveable(key = "codeId") { mutableStateOf<String?>(null) }

    var problem by mutableStateOf<PageOutcome?>(null)
        private set
    var isWorking by mutableStateOf(false)
        private set

    init {
        viewModelScope.launch {
            snapshotFlow { code.words }.collect { typed ->
                if (typed.isNotEmpty()) problem = null
                if (typed.length == VERIFICATION_CODE_LENGTH) prove(typed)
            }
        }
    }

    fun ask() {
        val address = email.words
        if (isWorking || address.isEmpty()) return
        isWorking = true
        problem = null
        viewModelScope.launch {
            when (val answer = store.askWorkCode(roleId, address)) {
                is WorkCode.Sent -> {
                    codeId = answer.id.toString()
                    sentTo = address
                }

                is WorkCode.Refused -> {
                    problem = answer.outcome
                }
            }
            isWorking = false
        }
    }

    /** Once it's right the page itself says the job is proved. */
    private fun prove(typed: String) {
        val address = sentTo ?: return
        val id = codeId ?: return
        if (isWorking) return
        isWorking = true
        viewModelScope.launch {
            val outcome =
                store.change(
                    PageChange.Proof(roleId, WorkEmailProofInput(code = typed, email = address, id = UUID.fromString(id))),
                )
            if (outcome != PageOutcome.Saved) {
                code.clearText()
                problem = outcome
            }
            isWorking = false
        }
    }

    fun useAnother() {
        sentTo = null
        codeId = null
        problem = null
        code.clearText()
    }
}

/** What stands behind a job at a company that runs its page, and the way to prove one that doesn't yet. */
@Composable
internal fun RoleProof(
    company: String,
    role: OwnRole,
    app: AppContainer,
) {
    val domain = role.companyDomain
    if (!role.isEmailProved && !role.isConfirmed && domain == null) return
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        HorizontalDivider()
        if (role.isEmailProved || role.isConfirmed) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (role.isEmailProved) ProofLine(stringResource(R.string.people_proved)) { DoneMark() }
                if (role.isConfirmed) {
                    ProofLine(
                        stringResource(R.string.people_confirmed_by, company),
                    ) { ConfirmedMark(label = null, Modifier.size(markSize())) }
                }
            }
        } else if (domain != null) {
            ProofSteps(
                company,
                domain,
                viewModel(key = "proof-${role.id}") { RoleProofViewModel(role.id, app.ownPage, createSavedStateHandle()) },
            )
        }
    }
}

@Composable
private fun ProofLine(
    words: String,
    mark: @Composable () -> Unit,
) = Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
    mark()
    Text(words, style = MaterialTheme.typography.bodyMedium)
}

@Composable
private fun ProofSteps(
    company: String,
    domain: String,
    proof: RoleProofViewModel,
) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    val sentTo = proof.sentTo
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            stringResource(R.string.people_proof_title, company),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.titleMedium,
        )
        Text(
            if (sentTo == null) stringResource(R.string.people_proof_line) else stringResource(R.string.people_proof_sent, sentTo),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
    val problem =
        when (proof.problem) {
            null -> null
            PageOutcome.NotWorkEmail -> stringResource(R.string.people_proof_wrong_address, domain)
            PageOutcome.CodeExpired -> stringResource(R.string.people_proof_expired)
            PageOutcome.CodeWrong -> stringResource(R.string.people_proof_wrong)
            PageOutcome.TooManyCodes -> stringResource(R.string.people_proof_too_many)
            else -> stringResource(R.string.people_save_failed)
        }
    if (sentTo == null) {
        val label = stringResource(R.string.people_proof_line)
        OutlinedTextField(
            state = proof.email,
            modifier =
                Modifier.fillMaxWidth().semantics {
                    contentType = ContentType.EmailAddress
                    contentDescription = label
                },
            placeholder = { Text(exampleAddress(domain)) },
            isError = proof.problem == PageOutcome.NotWorkEmail,
            readOnly = proof.isWorking,
            keyboardOptions = addressKeyboard(KeyboardType.Email, ImeAction.Send),
            onKeyboardAction = { proof.ask() },
            lineLimits = TextFieldLineLimits.SingleLine,
        )
        problem?.let { ProofProblem(it) }
        OutlinedButton(
            onClick = proof::ask,
            modifier = Modifier.fillMaxWidth(),
            enabled = proof.email.words.isNotEmpty(),
            busy = proof.isWorking,
        ) { Text(stringResource(R.string.people_proof_send)) }
    } else {
        val label = stringResource(R.string.people_proof_code)
        val focus = remember { FocusRequester() }
        LaunchedEffect(Unit) { focus.requestFocus() }
        OutlinedTextField(
            state = proof.code,
            inputTransformation = VerificationCodeInput,
            modifier =
                Modifier.fillMaxWidth().focusRequester(focus).semantics {
                    contentType = ContentType.SmsOtpCode
                    contentDescription = label
                },
            isError = proof.problem == PageOutcome.CodeWrong,
            readOnly = proof.isWorking,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            lineLimits = TextFieldLineLimits.SingleLine,
        )
        problem?.let { ProofProblem(it) }
        TextButton(onClick = proof::useAnother, enabled = !proof.isWorking, edge = ButtonEdge.Start) {
            Text(stringResource(R.string.people_proof_other_address))
        }
    }
}

/** The sheet may end at the field above it. */
@Composable
private fun ProofProblem(words: String) {
    val intoView = remember { BringIntoViewRequester() }
    LaunchedEffect(words) { intoView.bringIntoView() }
    Box(Modifier.bringIntoViewRequester(intoView)) { InlineFailure(words) }
}

/** An address, the same in every language, as on the web. */
private fun exampleAddress(domain: String) = "you@$domain"
