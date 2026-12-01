# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve stack trace metadata for Play Console deobfuscation with mapping.txt
-keepattributes SourceFile,LineNumberTable
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Capacitor core & reflection-discovered plugins
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep @com.getcapacitor.annotation.NativePlugin class * { *; }
-keep class * extends com.getcapacitor.Plugin {
    public <init>();
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
}
-keep class * extends com.getcapacitor.BridgeActivity { *; }

# App entry points and custom Capacitor plugins
-keep class io.github.yesolve.runic.MainActivity { *; }
-keep class io.github.yesolve.runic.StartupAdPlugin { *; }
-keep class io.github.yesolve.runic.ShareCardPlugin { *; }

# WebView @JavascriptInterface bridge methods
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Cordova compatibility layer bundled by Capacitor
-keep class org.apache.cordova.** { *; }
-dontwarn org.apache.cordova.**

# Google Mobile Ads SDK (AdMob)
-keep class com.google.android.gms.ads.** { *; }
-keep class com.google.ads.** { *; }
-keep public class * extends android.content.ContentProvider { <init>(); }

# AndroidX Room / WorkManager / Startup (R8 fullMode reflection keep rules for AdMob & WorkManager)
-keep class * extends androidx.room.RoomDatabase { <init>(); *; }
-keep class androidx.room.** { *; }
-keep class androidx.work.** { *; }
-keep class * implements androidx.startup.Initializer { <init>(); *; }
