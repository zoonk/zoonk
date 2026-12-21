package com.zoonk.android.ui.components

import android.text.InputType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.InterceptPlatformTextInput
import androidx.compose.ui.platform.PlatformTextInputInterceptor
import androidx.compose.ui.platform.PlatformTextInputMethodRequest
import androidx.compose.ui.platform.PlatformTextInputSession

/**
 * Makes `autoCorrectEnabled = false` hold on Gboard and Samsung Keyboard, as far as a field can ask a keyboard:
 * Gboard still corrects a multi-line field without `TYPE_TEXT_FLAG_AUTO_CORRECT` unless it's a browser's field,
 * and Samsung Keyboard corrects any field until it also asks for no suggestions. Only the two together kept typed
 * words on both.
 */
@Composable
fun KeepTypedWords(
    keyboardOptions: KeyboardOptions,
    content: @Composable () -> Unit,
) {
    if (keyboardOptions.autoCorrectEnabled == false) InterceptPlatformTextInput(TypedWordsKept, content) else content()
}

private val TypedWordsKept =
    object : PlatformTextInputInterceptor {
        override suspend fun interceptStartInputMethod(
            request: PlatformTextInputMethodRequest,
            nextHandler: PlatformTextInputSession,
        ): Nothing =
            nextHandler.startInputMethod { attributes ->
                request.createInputConnection(attributes).also { attributes.inputType = keepingTypedWords(attributes.inputType) }
            }
    }

/** Only plain text is corrected; an email or a number keeps its own keyboard. */
private fun keepingTypedWords(inputType: Int): Int {
    val plainText =
        inputType and InputType.TYPE_MASK_CLASS == InputType.TYPE_CLASS_TEXT &&
            inputType and InputType.TYPE_MASK_VARIATION == InputType.TYPE_TEXT_VARIATION_NORMAL
    if (!plainText) return inputType
    return (inputType and InputType.TYPE_TEXT_FLAG_AUTO_CORRECT.inv()) or
        InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT or
        InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
}
