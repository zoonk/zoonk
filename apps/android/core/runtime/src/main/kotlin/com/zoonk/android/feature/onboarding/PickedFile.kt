package com.zoonk.android.feature.onboarding

import java.io.InputStream

/** A file the learner picked, read once when it's sent. */
class PickedFile(
    val name: String,
    val mimeType: String?,
    val size: Long?,
    val open: () -> InputStream,
)
