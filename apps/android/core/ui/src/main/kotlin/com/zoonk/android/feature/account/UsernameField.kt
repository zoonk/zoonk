package com.zoonk.android.feature.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedTextField
import com.zoonk.android.ui.components.textIconSize

/**
 * Main's `UsernameField`: the one field for a username, with the two addresses it opens as they type. A name they can't have
 * says why in the addresses' place, so nothing under it moves.
 */
@Composable
fun UsernameField(
    choice: UsernameChoice,
    hasPlus: Boolean,
    readOnly: Boolean,
    onDone: () -> Unit,
    modifier: Modifier = Modifier,
) = Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
    val status = choice.status
    val isWrong = status == UsernameStatus.Invalid || status == UsernameStatus.Taken
    val isTheirs =
        status == UsernameStatus.Available ||
            (status == UsernameStatus.Idle && choice.saved == choice.username && choice.saved.isNotEmpty())
    val message =
        when (status) {
            UsernameStatus.Taken -> stringResource(R.string.account_username_taken, choice.username)
            UsernameStatus.Invalid -> stringResource(R.string.account_username_rules)
            else -> null
        }
    val spoken =
        when (status) {
            UsernameStatus.Checking -> stringResource(R.string.account_username_checking)
            UsernameStatus.Available -> stringResource(R.string.account_username_available, choice.username)
            else -> null
        }

    OutlinedTextField(
        state = choice.field,
        maxLength = USERNAME_MAX_LENGTH,
        modifier =
            Modifier.fillMaxWidth().semantics {
                contentType = ContentType.Username
                message?.let { error(it) }
                spoken?.let { stateDescription = it }
            },
        label = stringResource(R.string.account_username),
        prefix = { Text("@") },
        trailingIcon =
            when {
                status == UsernameStatus.Checking -> ({ CircularProgressIndicator(Modifier.size(textIconSize(16.dp)), strokeWidth = 2.dp) })
                isTheirs -> ({ DoneMark() })
                else -> null
            },
        isError = isWrong,
        lineLimits = TextFieldLineLimits.SingleLine,
        readOnly = readOnly,
        keyboardOptions =
            KeyboardOptions(
                capitalization = KeyboardCapitalization.None,
                autoCorrectEnabled = false,
                keyboardType = KeyboardType.Ascii,
                imeAction = ImeAction.Done,
            ),
        onKeyboardAction = { onDone() },
    )
    Box {
        Addresses(choice.username, hasPlus, if (isWrong) Modifier.alpha(0f).clearAndSetSemantics {} else Modifier)
        Text(
            message.orEmpty(),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

@Composable
private fun Addresses(
    username: String,
    hasPlus: Boolean,
    modifier: Modifier,
) = Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
    AddressRow(R.drawable.ic_stat_zoonk, before = PAGE_ADDRESS, name = username)
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        val host = siteName(username)
        if (host == null) {
            AddressRow(R.drawable.ic_language, before = stringResource(R.string.account_username_no_site))
        } else {
            AddressRow(R.drawable.ic_language, name = host, after = SITE_DOMAIN)
            if (!hasPlus) {
                Text(
                    stringResource(R.string.account_with_subscription),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
    }
}

@Composable
private fun AddressRow(
    icon: Int,
    before: String = "",
    name: String = "",
    after: String = "",
) = Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
    MarkIcon(icon, size = 20.dp, tint = MaterialTheme.colorScheme.onSurfaceVariant)
    Text(
        buildAnnotatedString {
            append(before)
            withStyle(SpanStyle(color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Medium)) { append(name) }
            append(after)
        },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
    )
}

/** `toPersonHost`: a host can't start or end with a hyphen, and a browser shows one that starts with `xn--` in other letters. */
internal fun siteName(username: String): String? =
    username.replace('_', '-').takeUnless { it.startsWith('-') || it.endsWith('-') || it.startsWith("xn--") }

private const val PAGE_ADDRESS = "zoonk.com/@"
private const val SITE_DOMAIN = ".zoonk.me"
