package com.zoonk.android.feature.catalog

import java.util.UUID

fun String.toUuidOrNull(): UUID? = runCatching { UUID.fromString(this) }.getOrNull()
