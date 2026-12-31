package com.zoonk.android.feature.account

import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.delete
import androidx.compose.foundation.text.input.then
import com.zoonk.android.ui.components.fitTo

/** How many digits an emailed code has. */
const val VERIFICATION_CODE_LENGTH = 6

/** A code as it's typed or pasted: its digits alone. */
val VerificationCodeInput =
    InputTransformation {
        for (index in length - 1 downTo 0) {
            if (charAt(index) !in '0'..'9') delete(index, index + 1)
        }
    }.then(InputTransformation.fitTo(VERIFICATION_CODE_LENGTH))
