import type { AndroidProjectFile } from './types';

export const manifestAndResFiles: AndroidProjectFile[] = [
  {
    path: 'app/src/main/AndroidManifest.xml',
    name: 'AndroidManifest.xml',
    category: 'Manifest & Resources',
    language: 'xml',
    summary: 'Declares all required offline permissions (no INTERNET permission), foreground microphone service, accessibility service, and notification listener.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Notice: android.permission.INTERNET is intentionally omitted. X Pro is 100% offline. -->

    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.CALL_PHONE" />
    <uses-permission android:name="android.permission.READ_CONTACTS" />
    <uses-permission android:name="android.permission.SEND_SMS" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <!-- Needed to discover installed apps by spoken name ("open Spotify") -->
    <uses-permission
        android:name="android.permission.QUERY_ALL_PACKAGES"
        tools:ignore="QueryAllPackagesPermission" />

    <uses-feature
        android:name="android.hardware.microphone"
        android:required="true" />
    <uses-feature
        android:name="android.hardware.telephony"
        android:required="false" />
    <uses-feature
        android:name="android.hardware.camera.flash"
        android:required="false" />

    <application
        android:name=".XProApplication"
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.XPro">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:theme="@style/Theme.XPro">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Foreground service keeping offline wake-phrase listening alive -->
        <service
            android:name=".service.VoiceControlService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="microphone" />

        <!-- Accessibility service for Back, Home, Recents, Scroll, Screenshot & chat auto-send -->
        <service
            android:name=".service.XProAccessibilityService"
            android:enabled="true"
            android:exported="true"
            android:label="@string/accessibility_service_label"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>

        <!-- Notification listener for "read my messages" and "reply to [name]" -->
        <service
            android:name=".service.MessageNotificationListener"
            android:enabled="true"
            android:exported="true"
            android:label="@string/notification_listener_label"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter>
                <action android:name="android.service.notification.NotificationListenerService" />
            </intent-filter>
        </service>
    </application>
</manifest>
`,
  },
  {
    path: 'app/src/main/res/xml/accessibility_service_config.xml',
    name: 'accessibility_service_config.xml',
    category: 'Manifest & Resources',
    language: 'xml',
    summary: 'Grants gesture dispatch and window inspection for WhatsApp, Messenger, Home, Back, Recents, and Screenshots.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagRetrieveInteractiveWindows|flagReportViewIds|flagIncludeNotImportantViews"
    android:canPerformGestures="true"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="120" />
`,
  },
  {
    path: 'app/src/main/res/values/strings.xml',
    name: 'strings.xml',
    category: 'Manifest & Resources',
    language: 'xml',
    summary: 'App name, foreground notification strings, and Accessibility / Notification Access labels.',
    content: `<resources>
    <string name="app_name">X Pro</string>
    <string name="listening_channel_name">X Pro Voice Listener</string>
    <string name="listening_channel_description">Keeps offline wake-phrase listening active in the background.</string>
    <string name="accessibility_service_label">X Pro Voice Control</string>
    <string name="accessibility_service_description">Lets X Pro press Back, Home, Recents, scroll, take screenshots, and send confirmed WhatsApp or Messenger messages offline.</string>
    <string name="notification_listener_label">X Pro Message Reader</string>
</resources>
`,
  },
  {
    path: 'app/src/main/res/values/themes.xml',
    name: 'themes.xml',
    category: 'Manifest & Resources',
    language: 'xml',
    summary: 'Dark system window background so there is zero white flash on launch.',
    content: `<resources>
    <style name="Theme.XPro" parent="android:Theme.Material.NoActionBar">
        <item name="android:windowBackground">@color/xpro_canvas</item>
        <item name="android:statusBarColor">@color/xpro_canvas</item>
        <item name="android:navigationBarColor">@color/xpro_canvas</item>
    </style>
    <color name="xpro_canvas">#0A0E14</color>
</resources>
`,
  },
  {
    path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
    name: 'ic_launcher_foreground.xml',
    category: 'Manifest & Resources',
    language: 'xml',
    summary: 'Vector launcher foreground mark in sky blue.',
    content: `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#38BDF8"
        android:pathData="M54,32c-4.97,0 -9,4.03 -9,9v13c0,4.97 4.03,9 9,9s9,-4.03 9,-9V41C63,36.03 58.97,32 54,32z" />
    <path
        android:strokeColor="#38BDF8"
        android:strokeWidth="4.5"
        android:strokeLineCap="round"
        android:fillColor="#00000000"
        android:pathData="M37,54c0,9.39 7.61,17 17,17s17,-7.61 17,-17M54,71v9M45,80h18" />
</vector>
`,
  },
  {
    path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
    name: 'ic_launcher.xml',
    category: 'Manifest & Resources',
    language: 'xml',
    summary: 'Adaptive icon pairing dark slate background with the sky blue microphone mark.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/xpro_canvas" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`,
  },
];
