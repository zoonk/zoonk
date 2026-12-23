package com.zoonk.android.feature.brands

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.R
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.AlertDialog
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.TextButton
import kotlinx.coroutines.launch
import java.util.UUID

/** Whether the learner follows a brand, as the screen knows it; [needsAgreement] when following has them accept what it sees. */
data class Follow(
    val following: Boolean = false,
    val needsAgreement: Boolean = false,
)

/** The follows one screen asks for: a tap follows a brand or stops, and a company that sees its followers asks them first. */
@OptIn(SavedStateHandleSaveableApi::class)
class FollowViewModel(
    private val brands: BrandsStore,
    handle: SavedStateHandle,
) : ViewModel() {
    private var asked by handle.saveable(key = "asksAgreement") { mutableStateOf<String?>(null) }

    val visit = Visit(onEnd = { asked = null })

    /** A follow, or its end, that didn't save on this visit. */
    val failed = visit.outcome<Unit>()

    var saving by mutableStateOf(emptySet<UUID>())
        private set

    /** The brand whose first follow waits for the learner to accept what it sees. */
    val asking: UUID? get() = asked?.let(UUID::fromString)

    /** A [follow] not read yet finds out by itself: the server answers when an agreement is needed. */
    fun press(
        id: UUID,
        follow: Follow?,
    ) {
        when {
            id in saving -> {}

            follow?.following == true -> {
                save(id) { brands.unfollow(id) }
            }

            follow?.needsAgreement == true -> {
                asked = id.toString()
            }

            else -> {
                send(id, agreed = false)
            }
        }
    }

    fun agree() {
        val id = asking ?: return
        if (id !in saving) send(id, agreed = true)
    }

    fun dismiss() {
        if (asking !in saving) asked = null
    }

    private fun send(
        id: UUID,
        agreed: Boolean,
    ) = save(id) {
        val started = visit.number
        val result = brands.follow(id, agreed)
        val needsAgreement = result == MutationResult.Done(FollowAnswer.AgreementNeeded)
        if (started == visit.number) asked = id.toString().takeIf { needsAgreement && !agreed }
        // An answer that still asks after the learner agreed can't be accepted here.
        if (needsAgreement && agreed) MutationResult.Failed(ApiError.Unavailable) else result
    }

    private fun save(
        id: UUID,
        write: suspend () -> MutationResult<*>,
    ) {
        saving += id
        val started = visit.number
        viewModelScope.launch {
            val result = write()
            saving -= id
            if (result is MutationResult.Failed) failed.send(started, Unit)
        }
    }
}

/** Holds [follows]' visit on its screen, and asks before the first follow of the brand [brandOf] finds. */
@Composable
internal fun FollowVisit(
    follows: FollowViewModel,
    snackbars: AppSnackbars,
    brandOf: (UUID) -> BrandMark?,
) {
    VisitOf(follows.visit)
    ActOn(follows.failed) { snackbars.show(R.string.brands_save_failed) }
    val id = follows.asking ?: return
    val brand = brandOf(id) ?: return
    FollowAgreement(brand, busy = id in follows.saving, onAgree = follows::agree, onDismiss = follows::dismiss)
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

/** Follows a brand and says so in place; pressed again, it stops. */
@Composable
internal fun FollowButton(
    name: String,
    following: Boolean,
    busy: Boolean,
    onClick: () -> Unit,
) {
    val spoken = stringResource(if (following) R.string.brands_following_named else R.string.brands_follow_named, name)
    OutlinedButton(
        onClick = onClick,
        modifier = Modifier.semantics { contentDescription = spoken },
        busy = busy,
        size = ButtonSize.Small,
        leadingIcon = { ButtonIcon(if (following) R.drawable.ic_check else R.drawable.ic_add) },
    ) {
        Text(stringResource(if (following) R.string.brands_following else R.string.brands_follow), Modifier.clearAndSetSemantics {})
    }
}
