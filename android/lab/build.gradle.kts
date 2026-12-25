plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.mimicproof.lab"
    compileSdk = 36
    defaultConfig {
        applicationId = "dev.mimicproof.lab"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
    buildFeatures { compose = true }
}

// Only this test app uses them. All are part of AndroidX under the Apache License 2.0.
dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.08.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.recyclerview:recyclerview:1.4.0")
}
