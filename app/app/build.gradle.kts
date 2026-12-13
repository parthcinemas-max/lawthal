import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// Where the app looks for new pieces. Until the domain is live this stays empty and the app
// reads only the snapshot bundled at build time (assets/feed.json, copied from dist/api/feed.json).
val feedUrl: String = (project.findProperty("lawthal.feedUrl") as String?) ?: ""

android {
    namespace = "com.lawthal.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.lawthal.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "FEED_URL", "\"$feedUrl\"")
    }

    signingConfigs {
        // Release signing reads keystore details from ~/.gradle/gradle.properties or the environment,
        // never from this repository. See app/PLAY-RELEASE.md.
        create("release") {
            val ks = (project.findProperty("lawthal.keystore") as String?) ?: System.getenv("LAWTHAL_KEYSTORE")
            if (ks != null) {
                storeFile = file(ks)
                storePassword = (project.findProperty("lawthal.storePassword") as String?) ?: System.getenv("LAWTHAL_STORE_PASSWORD")
                keyAlias = (project.findProperty("lawthal.keyAlias") as String?) ?: System.getenv("LAWTHAL_KEY_ALIAS")
                keyPassword = (project.findProperty("lawthal.keyPassword") as String?) ?: System.getenv("LAWTHAL_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (signingConfigs.getByName("release").storeFile != null) signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { compose = true; buildConfig = true }
    packaging { resources.excludes += "/META-INF/{AL2.0,LGPL2.1}" }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all {
            it.systemProperty("robolectric.dependency.repo.url", "https://maven-central.storage-download.googleapis.com/maven2")
            it.systemProperty("lawthal.shots", rootProject.file("screens").absolutePath)
            it.maxHeapSize = "3g"
        }
    }
}

kotlin { compilerOptions { jvmTarget.set(JvmTarget.JVM_17) } }

dependencies {
    val bom = platform("androidx.compose:compose-bom:2025.10.01")
    implementation(bom)
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-compose:1.11.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.work:work-runtime-ktx:2.10.5")
    implementation("androidx.browser:browser:1.9.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation("androidx.compose.ui:ui-test-junit4")
}
