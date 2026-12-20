import type { AndroidProjectFile } from './types';

export const gradleFiles: AndroidProjectFile[] = [
  {
    path: 'settings.gradle.kts',
    name: 'settings.gradle.kts',
    category: 'Gradle & Root',
    language: 'gradle',
    summary: 'Root project definition and Maven repository configuration for X Pro.',
    content: `pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\\\.android.*")
                includeGroupByRegex("com\\\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "XPro"
include(":app")
`,
  },
  {
    path: 'build.gradle.kts',
    name: 'build.gradle.kts',
    category: 'Gradle & Root',
    language: 'gradle',
    summary: 'Top-level Gradle plugins shared by the app module.',
    content: `plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
}
`,
  },
  {
    path: 'gradle.properties',
    name: 'gradle.properties',
    category: 'Gradle & Root',
    language: 'properties',
    summary: 'JVM memory, AndroidX, and Kotlin code-style defaults.',
    content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
  },
  {
    path: 'gradle/libs.versions.toml',
    name: 'libs.versions.toml',
    category: 'Gradle & Root',
    language: 'toml',
    summary: 'Central version catalog for Compose, Material 3, Coroutines, DataStore, and optional Vosk.',
    content: `[versions]
agp = "8.7.2"
kotlin = "2.0.21"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.11.00"
navigationCompose = "2.8.4"
datastore = "1.1.1"
coroutines = "1.9.0"
vosk = "0.3.47"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }
androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
kotlinx-coroutines-android = { group = "org.jetbrains.kotlinx", name = "kotlinx-coroutines-android", version.ref = "coroutines" }
# Optional offline Vosk engine fallback (uncomment in app/build.gradle.kts if SpeechRecognizer is unreliable)
vosk-android = { group = "com.alphacephei", name = "vosk-android", version.ref = "vosk" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
`,
  },
  {
    path: 'app/build.gradle.kts',
    name: 'app/build.gradle.kts',
    category: 'Gradle & Root',
    language: 'gradle',
    summary: 'Module configuration targeting Android 8.0 (API 26) through Android 15 (API 35).',
    content: `plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "com.xpro.voice"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.xpro.voice"
        minSdk = 26 // Android 8.0 Oreo
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.kotlinx.coroutines.android)

    // Optional Vosk offline speech engine fallback (requires placing an unpacked
    // English model inside app/src/main/assets/model-en-us/):
    // implementation(libs.vosk.android)
}
`,
  },
  {
    path: 'app/proguard-rules.pro',
    name: 'proguard-rules.pro',
    category: 'Gradle & Root',
    language: 'properties',
    summary: 'ProGuard keep rules for accessibility and notification listener services.',
    content: `-keep class com.xpro.voice.service.XProAccessibilityService { *; }
-keep class com.xpro.voice.service.MessageNotificationListener { *; }
-keep class com.xpro.voice.service.VoiceControlService { *; }
`,
  },
  {
    path: 'README.md',
    name: 'README.md',
    category: 'Gradle & Root',
    language: 'markdown',
    summary: 'Quick-start instructions for offline speech packs, Vosk fallback, and APK builds.',
    content: `# X Pro — Offline Android Voice Command Controller

X Pro is a 100% offline Android voice controller built with Kotlin and Jetpack Compose.
It uses zero LLMs and zero internet permissions (no \`android.permission.INTERNET\` in the manifest).

## Build and install the APK

1. Open this folder in **Android Studio Ladybug (2024.2+)** with JDK 17.
2. Let Gradle sync.
3. Connect your Android phone (Android 8.0+) with **USB Debugging** enabled.
4. Run from terminal:
   \`\`\`bash
   ./gradlew assembleDebug
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   \`\`\`
   Or click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)** inside Android Studio.

## Download the offline speech pack on your phone

1. Open **Settings -> System -> Languages -> Speech -> Offline speech recognition**.
   (On Samsung/Pixel devices: **Settings -> Google -> Settings for Google apps -> Search, Assistant & Voice -> Voice -> Offline speech recognition**.)
2. Download **English (US)** (or your preferred language).

## Optional Vosk offline engine fallback

If your phone's built-in \`SpeechRecognizer\` stops or requires online fallback:
1. Download \`vosk-model-small-en-us-0.15\` from https://alphacephei.com/vosk/models
2. Unzip it to \`app/src/main/assets/model-en-us/\`
3. Uncomment \`implementation(libs.vosk.android)\` in \`app/build.gradle.kts\`
4. Switch **Speech Engine** to **Vosk Offline Model** in X Pro Settings.
5. Wire the \`VoskModel\` initialization block noted inside \`VoskOfflineEngine.kt\`.

## First-launch permissions

X Pro asks for permissions one by one on first launch:
- Microphone (\`RECORD_AUDIO\`)
- Notifications (\`POST_NOTIFICATIONS\`, Android 13+)
- Contacts (\`READ_CONTACTS\`)
- Phone Calls (\`CALL_PHONE\`)
- SMS (\`SEND_SMS\`)
- Accessibility Service (Back, Home, Recents, Scroll, Screenshot, WhatsApp/Messenger send)
- Notification Access (Read and reply to unread messages)
`,
  },
];
