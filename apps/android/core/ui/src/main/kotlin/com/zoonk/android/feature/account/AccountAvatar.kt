package com.zoonk.android.feature.account

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import com.zoonk.android.feature.people.PersonPhoto
import com.zoonk.api.models.MeUser

/** The account's mark, the same photo or initials as on their page. An account without a name goes by its email. */
@Composable
fun AccountAvatar(
    user: MeUser,
    size: Dp,
    modifier: Modifier = Modifier,
) = PersonPhoto(user.name.ifBlank { user.email }, user.image, size, modifier)
