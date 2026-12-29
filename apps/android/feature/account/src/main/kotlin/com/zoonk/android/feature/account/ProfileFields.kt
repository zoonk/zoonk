package com.zoonk.android.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.submitOnEnter

@Composable
fun ProfileFields(
    form: ProfileFormViewModel,
    /** Whether they subscribe, which an address of their own takes. */
    hasPlus: Boolean = false,
    setupAction: (@Composable () -> Unit)? = null,
) {
    val isSetup = setupAction != null
    val nameFocus = remember { FocusRequester() }
    val submit = {
        if (isSetup || form.isChanged) {
            form.save()
        }
    }
    val nameHint = if (form.isNameTooLong) stringResource(R.string.account_name_too_long) else null
    LaunchedEffect(Unit) { if (isSetup) nameFocus.requestFocus() }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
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
            isError = form.isNameTooLong,
            lineLimits = TextFieldLineLimits.SingleLine,
            readOnly = form.isSaving,
            keyboardOptions =
                KeyboardOptions(
                    capitalization = KeyboardCapitalization.Words,
                    imeAction = ImeAction.Next,
                ),
        )

        UsernameField(form.choice, hasPlus, readOnly = form.isSaving, onDone = submit)

        if (setupAction != null) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                setupAction()
                val failure = nameHint ?: profileSaveError(form)
                AuthStatus(failure)
            }
        }
    }
}

@Composable
fun ProfileSaveFailure(form: ProfileFormViewModel) {
    profileSaveError(form)?.let { AuthStatus(it) }
}

@Composable
private fun profileSaveError(form: ProfileFormViewModel): String? =
    when (form.failure) {
        null, AccountFailure.UsernameTaken -> null
        AccountFailure.NameRefused -> stringResource(R.string.account_name_refused)
        AccountFailure.Network -> stringResource(R.string.account_failure_network)
        else -> stringResource(R.string.account_save_failed)
    }
