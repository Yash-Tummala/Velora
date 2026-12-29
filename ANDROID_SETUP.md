# Building the Velora Android App (Capacitor)

Velora already includes `capacitor.config.json` (`appId: "app.velora.finance"`, `webDir: "dist"`). When you're ready to generate an installable `.apk` or Play Store `.aab` on your machine:

## Prerequisites
- **Node.js 18+**
- **Android Studio** (with Android SDK & Java 17+)

## Steps

1. **Install Capacitor packages**
   ```powershell
   npm install @capacitor/core @capacitor/android
   npm install -D @capacitor/cli
   ```

2. **Build the web app and add the Android platform**
   ```powershell
   npm run build
   npx cap add android
   ```

3. **Sync web assets into Android** (run after every web update)
   ```powershell
   npm run android:sync
   ```

4. **Open in Android Studio to run or build APK**
   ```powershell
   npm run android:open
   ```
   - Inside Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

## Optional: Google OAuth Deep Link on Android
1. In **Supabase → Authentication → URL Configuration → Redirect URLs**, add:
   ```
   app.velora.finance://login-callback
   ```
2. Add the corresponding `<intent-filter>` in `android/app/src/main/AndroidManifest.xml` for `android:scheme="app.velora.finance"` and `android:host="login-callback"`.
