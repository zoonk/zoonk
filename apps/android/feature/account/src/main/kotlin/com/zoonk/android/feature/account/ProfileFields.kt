package com.zoonk.android.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.then
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.submitOnEnter

@Composable
fun ProfileFields(
    form: ProfileFormViewModel,
    modifier: Modifier = Modifier,
    setupAction: (@Composable () -> Unit)? = null,
) {
    val isSetup = setupAction != null
    val nameFocus = remember { FocusRequester() }
    var isEditingUsername by rememberSaveable { mutableStateOf(!isSetup) }
    val showsUsernameField =
        isEditingUsername || form.username.isEmpty() || form.failure == AccountFailure.UsernameTaken ||
            form.usernameStatus == UsernameStatus.Taken || form.usernameStatus == UsernameStatus.Invalid
    val submit = {
        if (isSetup) {
            form.continueSetup()
        } else if (form.isChanged) {
            form.save()
        }
    }
    val nameHint = nameError(form)
    LaunchedEffect(Unit) { if (isSetup) nameFocus.requestFocus() }

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        OutlinedTextField(
            state = form.nameField,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .focusRequester(nameFocus)
                    .submitOnEnter(form.nameField, submit)
                    .semantics {
                        contentType = ContentType.PersonFullName
                        if (nameHint != null) error(nameHint)
                    },
            label = stringResource(R.string.account_name),
            supportingText =
                nameHint?.takeUnless { isSetup }?.let { hint ->
                    { Text(hint, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
                },
            isError = form.isNameTooLong || form.showNameRequired,
            lineLimits = TextFieldLineLimits.SingleLine,
            readOnly = form.isSaving,
            keyboardOptions =
                KeyboardOptions(
                    capitalization = KeyboardCapitalization.Words,
                    imeAction = if (showsUsernameField) ImeAction.Next else ImeAction.Done,
                ),
            onKeyboardAction =
                if (showsUsernameField) {
                    null
                } else {
                    { submit() }
                },
        )

        val status = form.usernameStatus
        val isWrong = form.showUsernameRequired || status == UsernameStatus.Invalid || status == UsernameStatus.Taken
        val hint = if (showsUsernameField) usernameHint(form) else null
        if (showsUsernameField) {
            OutlinedTextField(
                state = form.usernameField,
                maxLength = USERNAME_MAX_LENGTH,
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .onFocusChanged { if (it.isFocused) isEditingUsername = true }
                        .semantics {
                            contentType = ContentType.Username
                            if (isWrong && hint != null) error(hint)
                        },
                label = stringResource(R.string.account_username),
                prefix = { Text("@") },
                supportingText =
                    if (isSetup) {
                        null
                    } else {
                        { Text(hint.orEmpty(), Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
                    },
                isError = isWrong,
                lineLimits = TextFieldLineLimits.SingleLine,
                readOnly = form.isSaving,
                keyboardOptions =
                    KeyboardOptions(
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        keyboardType = KeyboardType.Ascii,
                        imeAction = ImeAction.Done,
                    ),
                onKeyboardAction = { submit() },
            )
        }

        if (setupAction != null) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                setupAction()
                val failure = nameHint ?: profileSaveError(form)
                AuthStatus(failure ?: hint, quiet = failure == null && !isWrong)
            }
        }
    }
}

@Composable
private fun usernameHint(form: ProfileFormViewModel): String? =
    when (form.usernameStatus) {
        UsernameStatus.Checking -> stringResource(R.string.account_username_checking)
        UsernameStatus.Available -> stringResource(R.string.account_username_available, form.username)
        UsernameStatus.Taken -> stringResource(R.string.account_username_taken, form.username)
        UsernameStatus.Invalid -> stringResource(R.string.account_username_rules)
        UsernameStatus.Idle -> if (form.showUsernameRequired) stringResource(R.string.account_username_required) else null
    }

@Composable
fun ProfileSaveFailure(form: ProfileFormViewModel) {
    profileSaveError(form)?.let { FailureText(it) }
}

@Composable
private fun nameError(form: ProfileFormViewModel): String? =
    when {
        form.showNameRequired -> stringResource(R.string.account_name_required)
        form.isNameTooLong -> stringResource(R.string.account_name_too_long)
        else -> null
    }

@Composable
private fun profileSaveError(form: ProfileFormViewModel): String? =
    when (form.failure) {
        null, AccountFailure.UsernameTaken -> null
        AccountFailure.Network -> stringResource(R.string.account_failure_network)
        else -> stringResource(R.string.account_save_failed)
    }

@Composable
internal fun FailureText(
    message: String,
    modifier: Modifier = Modifier,
) {
    Text(
        text = message,
        modifier = modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}
