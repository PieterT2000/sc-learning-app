plugins {
    id("com.android.application") version "9.5.3"
}

val keystore: String? = System.getenv("ANDROID_KEYSTORE_FILE")

android {
    namespace = "uk.co.catechesis"
    compileSdk = 36
    buildFeatures { resValues = true }

    defaultConfig {
        applicationId = "uk.co.catechesis"
        minSdk = 26
        targetSdk = 36
        // Android installs an update only if this number is higher; CI passes its run number.
        versionCode = (findProperty("versionCode") as String? ?: "1").toInt()
        versionName = "1.0"
        resValue("string", "site", property("site") as String)
    }

    signingConfigs {
        if (keystore != null) create("release") {
            storeFile = file(keystore)
            storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias = "catechesis"
            keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
        }
    }
    buildTypes {
        release { signingConfig = signingConfigs.findByName("release") }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.browser:browser:1.10.0")
}
