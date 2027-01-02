package com.zoonk.schools.data

import android.content.Context
import com.zoonk.android.data.SealedFile
import com.zoonk.api.ApiJson

/** [PeopleHere] in a file only this app on this device can open, which no backup copies. */
class SealedPeople(
    context: Context,
) : PeopleHereFile {
    private val file =
        SealedFile(
            context,
            name = "people.pb",
            seal =
                SealedFile.Seal(
                    masterKey = "android-keystore://zoonk_school_people_key",
                    keyset = "people_keyset",
                    preferences = "zoonk_school_people_keyset",
                    associatedData = "zoonk-school-people",
                ),
            empty = PeopleHere(),
            content = PeopleHere.serializer(),
            // Who somebody is comes from the generated client, which this reads.
            json = ApiJson,
        )

    override suspend fun read(): PeopleHere = file.read()

    override suspend fun write(here: PeopleHere) = file.update { here }

    override suspend fun delete() = file.delete()
}
