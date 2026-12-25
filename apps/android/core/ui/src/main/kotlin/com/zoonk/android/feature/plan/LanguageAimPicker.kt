package com.zoonk.android.feature.plan

import android.content.res.Resources
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.languageName
import com.zoonk.api.models.LanguageAimChoicesInner
import java.util.Locale

fun languageAimTitle(
    resources: Resources,
    targetLanguage: String?,
    locale: Locale,
): String =
    if (targetLanguage.isNullOrEmpty()) {
        resources.getString(R.string.onboarding_aim_picker_title)
    } else {
        resources.getString(R.string.onboarding_aim_title, languageName(targetLanguage, locale))
    }

@Composable
fun languageAimName(aim: String): String? = languageAimNameResource(aim)?.let { stringResource(it) }

fun languageAimNameResource(aim: String): Int? =
    when (aim.removeSuffix("+")) {
        "A2" -> R.string.onboarding_aim_travel
        "B1" -> R.string.onboarding_aim_talk
        "B2" -> R.string.onboarding_aim_work
        "C1" -> R.string.onboarding_aim_fluent
        else -> null
    }

@Composable
fun LanguageAimSheet(
    aim: String?,
    choices: List<LanguageAimChoicesInner>,
    onDismiss: () -> Unit,
    onPick: (String) -> Unit,
    pending: Boolean = false,
    failed: Boolean = false,
    label: String? = null,
) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val title = stringResource(R.string.onboarding_aim_picker_title)
    TitledSheet(title, onDismiss) {
        ChoiceList(
            choices =
                choices.map { choice ->
                    Choice(
                        choice.aim.value,
                        listOfNotNull(
                            if (choice.aim.value == aim) label ?: aim else choice.aim.value,
                            languageAimName(choice.aim.value),
                        ).factsLine(),
                        null,
                    )
                },
            value = aim,
            label = title,
            readOnly = pending,
            busyValue = picked.takeIf { pending },
            onChange = {
                if (it == aim) {
                    onDismiss()
                } else {
                    picked = it
                    onPick(it)
                }
            },
        )
        if (failed) Text(stringResource(R.string.onboarding_save_failed), color = MaterialTheme.colorScheme.error)
    }
}
