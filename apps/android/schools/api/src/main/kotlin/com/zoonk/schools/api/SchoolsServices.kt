package com.zoonk.schools.api

import com.zoonk.api.apiRetrofit
import com.zoonk.schools.api.apis.AsksApi
import com.zoonk.schools.api.apis.AttendanceApi
import com.zoonk.schools.api.apis.CareApi
import com.zoonk.schools.api.apis.ClassesApi
import com.zoonk.schools.api.apis.ContactsApi
import com.zoonk.schools.api.apis.CustodyApi
import com.zoonk.schools.api.apis.DefaultApi
import com.zoonk.schools.api.apis.HealthApi
import com.zoonk.schools.api.apis.KeysApi
import com.zoonk.schools.api.apis.LearningApi
import com.zoonk.schools.api.apis.MarksApi
import com.zoonk.schools.api.apis.MessagesApi
import com.zoonk.schools.api.apis.NotesApi
import com.zoonk.schools.api.apis.PeopleApi
import com.zoonk.schools.api.apis.ResultsApi
import com.zoonk.schools.api.apis.TasksApi
import com.zoonk.schools.api.apis.TeachingApi
import com.zoonk.schools.api.apis.TestSheets
import com.zoonk.schools.api.apis.WorkApi
import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import retrofit2.create

/** The schools' operations, by their area. [baseUrl] is the API's versioned root, ending in `/v1/`. */
class SchoolsServices(
    baseUrl: HttpUrl,
    client: OkHttpClient,
) {
    private val retrofit = apiRetrofit(baseUrl, client)

    /** An adult's Zoonk account: the code we email and the session it opens. */
    val account: DefaultApi by lazy { retrofit.create() }
    val asks: AsksApi by lazy { retrofit.create() }
    val attendance: AttendanceApi by lazy { retrofit.create() }
    val care: CareApi by lazy { retrofit.create() }
    val classes: ClassesApi by lazy { retrofit.create() }
    val contacts: ContactsApi by lazy { retrofit.create() }
    val custody: CustodyApi by lazy { retrofit.create() }
    val health: HealthApi by lazy { retrofit.create() }
    val keys: KeysApi by lazy { retrofit.create() }
    val learning: LearningApi by lazy { retrofit.create() }
    val marks: MarksApi by lazy { retrofit.create() }
    val messages: MessagesApi by lazy { retrofit.create() }
    val notes: NotesApi by lazy { retrofit.create() }
    val people: PeopleApi by lazy { retrofit.create() }
    val results: ResultsApi by lazy { retrofit.create() }
    val tasks: TasksApi by lazy { retrofit.create() }
    val teaching: TeachingApi by lazy { retrofit.create() }
    val testSheets: TestSheets by lazy { retrofit.create() }
    val work: WorkApi by lazy { retrofit.create() }
}
