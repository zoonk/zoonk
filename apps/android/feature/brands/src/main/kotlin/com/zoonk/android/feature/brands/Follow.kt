package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.format.currentLocale
import kotlinx.coroutines.launch

/** Whether the learner follows a brand, as the screen knows it; [needsAgreement] when following has them accept what it sees. */
data class Follow(
    val following: Boolean = false,
    val needsAgreement: Boolean = false,
)

/** Following what a page is about: a tap follows or stops, and a company that sees its followers asks them first. */
@OptIn(SavedStateHandleSaveableApi::class)
class FollowViewModel(
    private val target: FollowTarget,
    private val brands: BrandsStore,
    handle: SavedStateHandle,
) : ViewModel() {
    /** The first follow waits for the learner to accept what the company sees. */
    var asksAgreement by handle.saveable(key = "asksAgreement") { mutableStateOf(false) }
        private set

    val visit = Visit(onEnd = { asksAgreement = false })

    /** A follow, or its end, that didn't save on this visit. */
    val failed = visit.outcome<Unit>()

    var isSaving by mutableStateOf(false)
        private set

    /** A [follow] not read yet finds out by itself: the server answers when an agreement is needed. */
    fun press(follow: Follow?) {
        when {
            isSaving -> {}

            follow?.following == true -> {
                save { brands.unfollow(target) }
            }

            follow?.needsAgreement == true -> {
                asksAgreement = true
            }

            else -> {
                send(agreed = false)
            }
        }
    }

    fun agree() {
        if (asksAgreement && !isSaving) send(agreed = true)
    }

    fun dismiss() {
        if (!isSaving) asksAgreement = false
    }

    private fun send(agreed: Boolean) =
        save {
            val started = visit.number
            val result = brands.follow(target, agreed)
            val needsAgreement = result == MutationResult.Done(FollowAnswer.AgreementNeeded)
            if (started == visit.number) asksAgreement = needsAgreement && !agreed
            // An answer that still asks after the learner agreed can't be accepted here.
            if (needsAgreement && agreed) MutationResult.Failed(ApiError.Unavailable) else result
        }

    private fun save(write: suspend () -> MutationResult<*>) {
        isSaving = true
        val started = visit.number
        viewModelScope.launch {
            val result = write()
            isSaving = false
            if (result is MutationResult.Failed) failed.send(started, Unit)
        }
    }
}

/** Follow in the bar of the page of [target], called [name]; [company] is who sees that the learner follows it. */
@Composable
internal fun PageFollow(
    target: FollowTarget,
    name: String,
    company: BrandMark,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val follows = viewModel(key = "follow-${target.id}") { FollowViewModel(target, app.brands, createSavedStateHandle()) }
    val read by app.brands.followState[target].collectShown()
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val language = currentLocale().language
    val listed = remember(target) { app.brands.isListedAsFollowed(target, language) }
    val follow = read.value?.let { Follow(it.following, it.needsAgreement) } ?: Follow(listed)

    VisitOf(follows.visit)
    ActOn(follows.failed) { app.snackbars.show(R.string.brands_save_failed) }
    val visitor = session is SessionState.SignedOut
    // Whoever has a session may follow it already, so the button waits, in its place, to say which.
    val waits = !visitor && !listed && (read == LoadState.Idle || read == LoadState.Loading)
    Box(if (waits) Modifier.alpha(0f).clearAndSetSemantics {} else Modifier) {
        FollowButton(name, follow.following, busy = follows.isSaving && !follows.asksAgreement) {
            if (visitor) {
                navigator.open(AppRoute.Login)
            } else if (!waits) {
                follows.press(follow)
            }
        }
    }
    if (follows.asksAgreement) FollowAgreement(company, busy = follows.isSaving, onAgree = follows::agree, onDismiss = follows::dismiss)
}

/** Shown once per company, before the first follow: the only thing it changes is what they see. */
@Composable
internal fun FollowAgreement(
    brand: BrandMark,
    busy: Boolean,
    onAgree: () -> Unit,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.brands_follow_question, brand.name))
                brand.website?.let {
                    Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
        },
        text = { Text(stringResource(R.string.brands_follow_agreement, brand.name)) },
        confirmButton = { TextButton(onClick = onAgree, busy = busy) { Text(stringResource(R.string.brands_follow)) } },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !busy) { Text(stringResource(R.string.brands_cancel)) } },
    )
}

/** Filled until pressed, since it's the one thing a page's bar asks for; followed, it stays as quiet as the rest. */
@Composable
private fun FollowButton(
    name: String,
    following: Boolean,
    busy: Boolean,
    onClick: () -> Unit,
) {
    val spoken = stringResource(if (following) R.string.brands_following_named else R.string.brands_follow_named, name)
    val modifier = Modifier.semantics { contentDescription = spoken }
    val icon: @Composable () -> Unit = { ButtonIcon(if (following) R.drawable.ic_check else R.drawable.ic_add) }
    val words: @Composable RowScope.() -> Unit = {
        Text(stringResource(if (following) R.string.brands_following else R.string.brands_follow), Modifier.clearAndSetSemantics {})
    }

    if (following) {
        OutlinedButton(onClick, modifier, busy = busy, size = ButtonSize.Small, leadingIcon = icon, content = words)
    } else {
        Button(onClick, modifier, busy = busy, size = ButtonSize.Small, leadingIcon = icon, content = words)
    }
}
