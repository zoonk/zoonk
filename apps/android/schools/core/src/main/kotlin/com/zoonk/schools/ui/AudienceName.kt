package com.zoonk.schools.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import com.zoonk.schools.R
import com.zoonk.schools.api.models.MessageAudience

/** "All of 7B", "15 families in 7B", or everyone. */
@Composable
fun audienceName(audience: MessageAudience): String {
    val className = audience.className ?: return stringResource(R.string.school_messages_to_school)
    return if (audience.isAll) {
        stringResource(R.string.school_messages_to_class, className)
    } else {
        pluralStringResource(R.plurals.school_messages_to_some, audience.count.toInt(), audience.count, className)
    }
}
