package com.zoonk.android.feature.account

import android.content.ActivityNotFoundException
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.browser.auth.AuthTabIntent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.BuildConfig
import com.zoonk.android.data.LoginMethod
import com.zoonk.android.data.SessionState
import com.zoonk.android.navigation.AppLink
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.HostSheets
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LinkText
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.BarNoteInPage
import com.zoonk.android.ui.scaffold.LocalBarNoteRoom
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.centeredOverBar
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import kotlinx.coroutines.launch
import kotlin.coroutines.cancellation.CancellationException

/**
 * Main's central login as a task: Google, Apple, a passkey and an email code, then profile setup and the offer of a
 * passkey for a new account. A guest signing in keeps its plan. It closes once an account is signed in and set up.
 */
@Composable
fun LoginScreen(
    app: AppContainer,
    navigator: AppNavigator,
) {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val signedIn = (session as? SessionState.SignedIn)?.takeUnless { it.isGuest }
    val needsName = signedIn?.account?.user?.needsProfileSetup == true
    val signUp = viewModel { SignUpViewModel(app.passkeys, createSavedStateHandle()) }

    LaunchedEffect(signedIn?.session, needsName) {
        when {
            signedIn == null -> {}

            needsName -> {
                signUp.askForName(signedIn.session)
            }

            else -> {
                signUp.finishNaming(signedIn.session)
            }
        }
    }
    LaunchedEffect(signUp.step) { if (signUp.step == SignUpViewModel.Step.Over) navigator.closeTask() }

    val offered = signedIn?.session?.takeIf { !needsName && signUp.step == SignUpViewModel.Step.Offer }

    TaskScaffold(
        onClose = navigator::closeTask,
        bottomBar = offered?.let { { PasskeyOfferActions(signUp, it) } },
        note = if (signUp.hasFailed) ({ BarError(stringResource(R.string.account_failure_passkey_change)) }) else null,
        lonePage = true,
    ) { padding ->
        AuthColumn(padding, centered = offered != null) {
            when {
                signedIn == null && session == SessionState.Restoring && signUp.isUnderWay -> {}

                signedIn == null -> {
                    SignIn(app, navigator, isReady = session.isResolved)
                }

                needsName || signUp.isNaming(signedIn.session) -> {
                    ProfileSetup(app, signedIn, isLeaving = !needsName)
                }

                offered != null -> {
                    PasskeyOffer(signUp)
                }
            }
        }
    }
}

@Composable
private fun SignIn(
    app: AppContainer,
    navigator: AppNavigator,
    isReady: Boolean,
) {
    val signIn = viewModel { SignInViewModel(app.account, app.passkeys, app.sessions, createSavedStateHandle()) }
    val sentTo = signIn.codeSentTo

    BackHandler(enabled = sentTo != null, onBack = signIn::changeEmail)

    if (sentTo == null) {
        LaunchedEffect(isReady) { if (isReady) signIn.offerPasskey() }
        Methods(signIn, navigator)
    } else {
        CodeEntry(signIn, sentTo)
    }
}

@Composable
fun Methods(
    signIn: SignInViewModel,
    navigator: AppNavigator,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val work = signIn.work
    val apple =
        rememberLauncherForActivityResult(AuthTabIntent.AuthenticateUserResultContract()) { result ->
            val url = result.resultUri?.takeIf { result.resultCode == AuthTabIntent.RESULT_OK }?.toString()
            signIn.finishApple(url?.let(AppLink::appleCallback))
        }
    VisitOf(signIn.visit)
    HostSheets(signIn.window)

    StepTitle(stringResource(R.string.account_sign_in_title))
    if (signIn.appleExpired) AuthDescription(stringResource(R.string.account_sign_in_expired))

    if (BuildConfig.GOOGLE_SERVER_CLIENT_ID.isNotEmpty()) {
        ProviderButton(
            text = stringResource(R.string.account_continue_with_google),
            icon = R.drawable.ic_google_logo,
            tinted = false,
            isLastUsed = signIn.lastLogin == LoginMethod.Google,
            isWorking = work == SignInWork.Google,
            enabled = work == null,
        ) {
            signIn.startGoogle()
            scope.launch {
                // Recreation cancels the sheet with this screen; the view model outlives it, so it's told.
                val token =
                    try {
                        requestGoogleIdToken(context, BuildConfig.GOOGLE_SERVER_CLIENT_ID)
                    } catch (e: CancellationException) {
                        signIn.finishGoogle(GoogleIdToken.Canceled)
                        throw e
                    }
                signIn.finishGoogle(token)
            }
        }
    }

    // Apple accepts only registered https return pages, so builds without a Services ID can't offer it.
    if (BuildConfig.APPLE_CLIENT_ID.isNotEmpty()) {
        ProviderButton(
            text = stringResource(R.string.account_continue_with_apple),
            icon = R.drawable.ic_apple_logo,
            tinted = true,
            isLastUsed = signIn.lastLogin == LoginMethod.Apple,
            isWorking = work == SignInWork.Apple,
            enabled = work == null,
        ) {
            scope.launch {
                val url = signIn.startApple() ?: return@launch
                try {
                    AuthTabIntent.Builder().build().launch(apple, url.toUri(), AppLink.APPLE_RETURN_HOST, AppLink.APPLE_RETURN_PATH)
                } catch (e: ActivityNotFoundException) {
                    signIn.failApple(e.javaClass.simpleName)
                }
            }
        }
    }

    if (signIn.hasPasskeys) {
        ProviderButton(
            text = stringResource(R.string.account_log_in_with_passkey),
            icon = R.drawable.ic_key,
            tinted = true,
            isLastUsed = signIn.lastLogin == LoginMethod.Passkey,
            isWorking = work == SignInWork.Passkey,
            enabled = work == null,
            onClick = signIn::startPasskey,
        )
    }

    if (BuildConfig.GOOGLE_SERVER_CLIENT_ID.isNotEmpty() || BuildConfig.APPLE_CLIENT_ID.isNotEmpty() || signIn.hasPasskeys) {
        OrDivider()
    }

    val failure = signIn.failure
    val message = failure?.let { failureMessage(it) }
    val invalidEmail = failure == AccountFailure.InvalidEmail || failure == AccountFailure.DisposableEmail
    LastUsed(signIn.lastLogin == LoginMethod.Email, onOutline = false) {
        OutlinedTextField(
            state = signIn.emailField,
            modifier =
                Modifier
                    .fillMaxWidth()
                    .semantics {
                        contentType = ContentType.EmailAddress
                        if (invalidEmail && message != null) error(message)
                    },
            label = stringResource(R.string.account_email),
            placeholder = { Text(stringResource(R.string.account_email_placeholder)) },
            isError = invalidEmail,
            lineLimits = TextFieldLineLimits.SingleLine,
            readOnly = work == SignInWork.SendCode,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, autoCorrectEnabled = false, imeAction = ImeAction.Go),
            onKeyboardAction = { signIn.sendCode() },
        )
    }

    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        WorkingButton(
            stringResource(R.string.account_continue),
            isWorking = work == SignInWork.SendCode,
            onClick = signIn::sendCode,
            enabled = signIn.email.isNotBlank(),
        )
        AuthStatus(message)
    }
    Agreement(navigator)
}

@Composable
fun CodeEntry(
    signIn: SignInViewModel,
    email: String,
) {
    StepTitle(stringResource(R.string.account_check_email_title))
    EmailCodeForm(
        signIn.code,
        email,
        submit = stringResource(R.string.account_continue),
        leave = stringResource(R.string.account_change_email),
        onLeave = signIn::changeEmail,
    )
}

@Composable
private fun ProfileSetup(
    app: AppContainer,
    signedIn: SessionState.SignedIn,
    isLeaving: Boolean,
) {
    val form =
        viewModel(
            key = "setup:${signedIn.session.localId}",
        ) { ProfileFormViewModel(app.account, signedIn.account.user, createSavedStateHandle()) }

    ProfileSetupForm(form, isLeaving)
}

@Composable
fun ProfileSetupForm(
    form: ProfileFormViewModel,
    isLeaving: Boolean = false,
) {
    StepTitle(stringResource(R.string.account_setup_title))
    ProfileFields(form) {
        WorkingButton(
            stringResource(R.string.account_continue),
            isWorking = form.isSaving || isLeaving,
            enabled = form.canSave,
            onClick = form::save,
        )
    }
}

@Composable
fun AuthColumn(
    padding: PaddingValues,
    centered: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val noteRoom = LocalBarNoteRoom.current
    Box(
        modifier =
            Modifier
                .fillMaxSize()
                .padding(padding)
                .consumeWindowInsets(padding)
                .imePadding()
                .barNoteViewport(noteRoom)
                .verticalScroll(rememberBarScrollState()),
        contentAlignment = Alignment.TopCenter,
        propagateMinConstraints = centered,
    ) {
        Column(
            modifier =
                Modifier
                    .then(if (centered) Modifier.centeredOverBar(noteRoom) else Modifier)
                    .widthIn(max = 480.dp)
                    .taskColumn()
                    .padding(vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            content()
            BarNoteInPage(noteRoom)
        }
    }
}

@Composable
internal fun AuthStatus(
    message: String?,
    modifier: Modifier = Modifier,
    quiet: Boolean = false,
) {
    Text(
        text = message.orEmpty(),
        modifier = modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = if (quiet) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

@Composable
internal fun AuthDescription(text: String) {
    Text(text = text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
}

@Composable
private fun ProviderButton(
    text: String,
    @DrawableRes icon: Int,
    tinted: Boolean,
    isLastUsed: Boolean,
    isWorking: Boolean,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    LastUsed(isLastUsed) {
        OutlinedButton(
            busy = isWorking,
            onClick = onClick,
            modifier = Modifier.fillMaxWidth(),
            enabled = enabled,
            leadingIcon = {
                Icon(
                    painterResource(icon),
                    contentDescription = null,
                    tint = if (tinted) LocalContentColor.current else Color.Unspecified,
                )
            },
        ) {
            Text(text)
        }
    }
}

/** "Last used" on the outline of the way in this device used last, or on the line of a field's label. */
@Composable
private fun LastUsed(
    isLastUsed: Boolean,
    onOutline: Boolean = true,
    content: @Composable () -> Unit,
) {
    Box {
        content()
        if (isLastUsed) {
            Text(
                text = stringResource(R.string.account_last_used),
                modifier =
                    if (onOutline) {
                        Modifier
                            .align(Alignment.TopEnd)
                            .padding(end = 12.dp)
                            .graphicsLayer { translationY = -size.height / 2 }
                            .background(MaterialTheme.colorScheme.background)
                            .padding(horizontal = 6.dp)
                    } else {
                        // Its line is 4dp shorter than the label's.
                        Modifier.align(Alignment.TopEnd).padding(top = 2.dp)
                    },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.labelSmall,
            )
        }
    }
}

@Composable
internal fun WorkingButton(
    text: String,
    isWorking: Boolean,
    onClick: () -> Unit,
    enabled: Boolean = true,
) {
    Button(
        busy = isWorking,
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        enabled = enabled,
    ) { Text(text) }
}

@Composable
private fun OrDivider() {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        HorizontalDivider(Modifier.weight(1f))
        Text(
            text = stringResource(R.string.account_or),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelLarge,
        )
        HorizontalDivider(Modifier.weight(1f))
    }
}

/** Main's footer, with its two links opening on the web. */
@Composable
private fun Agreement(navigator: AppNavigator) {
    val terms = stringResource(R.string.account_terms).replace(' ', '\u00a0')
    val privacy = stringResource(R.string.account_privacy).replace(' ', '\u00a0')
    val sentence = stringResource(R.string.account_agreement, terms, privacy)
    val text =
        buildAnnotatedString {
            append(sentence)
            listOf(terms to AppRoute.Terms, privacy to AppRoute.Privacy).forEach { (label, page) ->
                val start = sentence.indexOf(label)
                if (start >= 0) {
                    addLink(LinkAnnotation.Clickable(label) { navigator.open(page) }, start, start + label.length)
                }
            }
        }

    LinkText(text = text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
}

@Composable
internal fun failureMessage(failure: AccountFailure): String = stringResource(failureString(failure))

@StringRes
internal fun failureString(failure: AccountFailure): Int =
    when (failure) {
        AccountFailure.InvalidEmail -> R.string.account_failure_invalid_email
        AccountFailure.DisposableEmail -> R.string.account_failure_disposable_email
        AccountFailure.Network -> R.string.account_failure_network
        AccountFailure.RateLimited -> R.string.account_failure_rate_limited
        AccountFailure.WrongCode -> R.string.account_failure_wrong_code
        AccountFailure.CodeExpired -> R.string.account_failure_code_expired
        AccountFailure.CodeLocked -> R.string.account_failure_code_locked
        AccountFailure.CodeNotSent -> R.string.account_failure_code_not_sent
        AccountFailure.Delete -> R.string.settings_delete_failed
        AccountFailure.PasskeyDeleted -> R.string.account_failure_passkey_deleted
        AccountFailure.NoPasskeyHere -> R.string.account_failure_no_passkey
        AccountFailure.PasskeyUnavailable -> R.string.account_failure_passkey_unavailable
        AccountFailure.PasskeyChange -> R.string.account_failure_passkey_change
        else -> R.string.account_failure_sign_in
    }
