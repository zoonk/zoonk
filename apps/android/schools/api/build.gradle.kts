plugins {
    id("zoonk.api.client")
}

apiClient {
    contract = "schools"
    packageName = "com.zoonk.schools.api"
}

dependencies {
    // Both clients send and read alike, and a lesson is the same lesson in either contract.
    api(project(":api"))
}
