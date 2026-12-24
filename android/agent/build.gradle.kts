plugins { id("com.android.application") }

android {
    namespace = "dev.mimicproof.agent"
    compileSdk = 36
    defaultConfig {
        applicationId = "dev.mimicproof.agent"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }
}
