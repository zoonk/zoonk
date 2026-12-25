package com.zoonk.schools.family

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.MutationResult
import com.zoonk.schools.api.models.AskForAdultInputAsk
import com.zoonk.schools.api.models.AskForAdultInputAskAdultId
import com.zoonk.schools.api.models.AskForAdultInputAskForget
import com.zoonk.schools.api.models.AskForAdultInputAskGivenNameRelation
import com.zoonk.schools.api.models.ChooseLanguageInput
import com.zoonk.schools.data.FamilyStore
import java.util.UUID

/** What a family keeps about itself. A new phone counts once it's proved, and a new person once the office says yes. */
@OptIn(SavedStateHandleSaveableApi::class)
class DetailsViewModel(
    private val store: FamilyStore,
    private val childId: UUID,
    handle: SavedStateHandle,
) : ChangeViewModel(handle) {
    val address = handle.saveable(key = "address", saver = TextFieldState.Saver) { TextFieldState() }
    val code = TextFieldState()
    val givenName = handle.saveable(key = "givenName", saver = TextFieldState.Saver) { TextFieldState() }
    val familyName = handle.saveable(key = "familyName", saver = TextFieldState.Saver) { TextFieldState() }
    val alert = handle.saveable(key = "alert", saver = TextFieldState.Saver) { TextFieldState() }

    /** Where the code for a new phone or email went, partly hidden. */
    var sentTo by handle.saveable { mutableStateOf<String?>(null) }
        private set

    /** What a sheet sent is saved, so it closes. */
    val saved = visit.outcome<Unit>()

    fun removeContact(contactId: String) = change(contactId, contactId) { store.removeContact(childId, UUID.fromString(contactId)) }

    fun startAdding() {
        sentTo = null
        code.clearText()
        forgetProblem()
    }

    fun askCode() {
        val typed = address.text.toString().trim()
        change("code", typed) {
            val result = store.askNewContact(childId, typed)
            if (result is MutationResult.Done) sentTo = result.value
            result
        }
    }

    fun proveContact(typed: String) {
        code.clearText()
        val at = address.text.toString().trim()
        change("prove", at to typed, saved) { store.proveNewContact(childId, at, typed) }
    }

    fun askForAdult(relation: String) {
        val asked =
            AskForAdultInputAskGivenNameRelation(
                givenName = givenName.text.toString().trim(),
                relation = relation,
                familyName =
                    familyName.text
                        .toString()
                        .trim()
                        .ifEmpty { null },
            )
        change("adult", asked, saved) {
            store.askForAdult(childId, AskForAdultInputAsk.AskForAdultInputAskGivenNameRelationValue(asked), it)
        }
    }

    fun askToRemove(adultId: String) =
        change(adultId, adultId) {
            val asked = AskForAdultInputAskAdultId(UUID.fromString(adultId))
            store.askForAdult(childId, AskForAdultInputAsk.AskForAdultInputAskAdultIdValue(asked), it)
        }

    /** Takes back what they asked the office. */
    fun forgetAsked(requestId: String) =
        change(requestId, requestId) {
            val asked = AskForAdultInputAskForget(UUID.fromString(requestId))
            store.askForAdult(childId, AskForAdultInputAsk.AskForAdultInputAskForgetValue(asked), it)
        }

    fun chooseLanguage(language: ChooseLanguageInput.Language) = change("language", language) { store.chooseLanguage(childId, language) }

    fun correctAlert() {
        val said = alert.text.toString().trim()
        change("alert", said, saved) { store.correctAlert(childId, said, it) }
    }

    fun forgetAlert() = change("alert", Unit) { store.correctAlert(childId, null, it) }

    fun sayAi(mayUse: Boolean) = change("ai", mayUse) { store.sayAi(childId, mayUse) }

    /** Nothing somebody typed waits for the next thing they add. */
    fun clearSheets() {
        listOf(address, code, givenName, familyName, alert).forEach { it.clearText() }
        sentTo = null
    }
}
