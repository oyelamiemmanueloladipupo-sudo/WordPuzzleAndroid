# Word Puzzle🧩 Android project

This Android Studio project wraps the inspected Word Puzzle website in a native Android WebView app.
The original game screens and game flow are retained.

## Added
- App name: Word Puzzle🧩
- Launcher icon: 🧩
- Settings gear on the game page
- Easy / Medium / Difficult selection
- Sound on/off preference
- Settings saved locally on the phone
- Difficulty applies to the next game; sound changes immediately

## Build an installable APK
This is the complete Android Studio project source. It is not a precompiled APK because an Android SDK/Gradle build environment is not available here.

1. Install Android Studio on your computer.
2. Extract this ZIP file.
3. In Android Studio choose **Open**, then select the extracted `WordPuzzleAndroid` folder (the folder containing `settings.gradle`).
4. Allow Android Studio to sync/download the Android Gradle plugin and SDK components.
5. Connect an Android phone with USB debugging enabled, or use an Android emulator.
6. Choose **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
7. When the build finishes, choose **Locate**. The APK is normally at `app/build/outputs/apk/debug/app-debug.apk`.
8. Transfer `app-debug.apk` to your Android phone and install it. If Android asks, allow installation from that file manager/source.

For a release APK suitable for sharing, use **Build > Generate Signed Bundle / APK** and create a signing key. Keep the key private and backed up.

## Project layout
- `app/src/main/assets/www/index.html` — game page and settings UI
- `app/src/main/assets/www/index.js` — game logic and saved preferences
- `app/src/main/java/com/oyelami/wordpuzzle/MainActivity.java` — Android WebView wrapper
- `app/src/main/res/` — app launcher icons and theme

The HTML and JavaScript are bundled inside the APK, so the app works offline and does not need a website host.
