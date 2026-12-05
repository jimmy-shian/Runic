package io.github.yesolve.runic;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import androidx.core.app.ShareCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Locale;

/**
 * 原生圖卡與戰報文字分享及相簿儲存外掛：
 * - shareImageWithText：寫入 App Cache 並以 FileProvider 搭配 ACTION_SEND 分享圖卡與戰報文字。
 * - saveImageToGallery：透過 MediaStore（Android 10+ 無需額外權限）或相簿目錄將 PNG 圖卡儲存至裝置。
 */
@CapacitorPlugin(name = "ShareCard")
public class ShareCardPlugin extends Plugin {

    private static final String TAG = "ShareCardPlugin";
    private String pendingLaunchUrl = null;

    @Override
    public void load() {
        Activity activity = getActivity();
        if (activity != null) {
            captureLaunchIntent(activity.getIntent(), false);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureLaunchIntent(intent, true);
    }

    private void captureLaunchIntent(Intent intent, boolean notify) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri data = intent.getData();
        if (data == null) {
            return;
        }
        String url = data.toString();
        if (url == null || url.isEmpty()) {
            return;
        }
        if (notify && hasListeners("appUrlOpen")) {
            JSObject event = new JSObject();
            event.put("url", url);
            notifyListeners("appUrlOpen", event);
        } else {
            pendingLaunchUrl = url;
        }
    }

    @PluginMethod
    public void getPendingLaunchUrl(PluginCall call) {
        JSObject result = new JSObject();
        result.put("url", pendingLaunchUrl);
        pendingLaunchUrl = null;
        call.resolve(result);
    }

    @PluginMethod
    public void shareImageWithText(PluginCall call) {
        Activity activity = getActivity();
        Context context = getContext();
        if (activity == null || context == null || activity.isFinishing()) {
            call.reject("Activity unavailable");
            return;
        }

        byte[] imageBytes = decodePngBytes(call);
        if (imageBytes == null) {
            return;
        }

        String rawFilename = call.getString("filename", "runic-result.png");
        String safeFilename = sanitizeFilename(rawFilename);
        String text = call.getString("text", "");
        String title = call.getString("title", "Runic");
        final String shareText = text != null ? text : "";
        final String shareTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "Runic";

        final Uri contentUri;
        try {
            File outFile = new File(context.getCacheDir(), safeFilename);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(imageBytes);
                fos.flush();
            }
            String authority = context.getPackageName() + ".fileprovider";
            contentUri = FileProvider.getUriForFile(context, authority, outFile);
        } catch (Exception e) {
            Log.e(TAG, "Failed to write share card PNG", e);
            call.reject("Failed to prepare share card image", e);
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                ShareCompat.IntentBuilder builder = new ShareCompat.IntentBuilder(activity)
                    .setType("image/*")
                    .setStream(contentUri)
                    .setSubject(shareTitle)
                    .setChooserTitle(shareTitle);
                if (!shareText.isEmpty()) {
                    builder.setText(shareText);
                }

                Intent shareIntent = builder.getIntent();
                shareIntent.setAction(Intent.ACTION_SEND);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                if (!shareText.isEmpty()) {
                    shareIntent.putExtra(Intent.EXTRA_TEXT, shareText);
                }
                ClipData clipData = ClipData.newUri(context.getContentResolver(), shareTitle, contentUri);
                if (!shareText.isEmpty()) {
                    clipData.addItem(context.getContentResolver(), new ClipData.Item(shareText));
                }
                shareIntent.setClipData(clipData);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, shareTitle);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(chooser);

                JSObject result = new JSObject();
                result.put("shared", true);
                call.resolve(result);
            } catch (Exception e) {
                Log.e(TAG, "Failed to launch share chooser", e);
                call.reject("Failed to open share chooser", e);
            }
        });
    }

    @PluginMethod
    public void shareText(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Activity unavailable");
            return;
        }

        String text = call.getString("text", "");
        String title = call.getString("title", "Runic");
        final String shareText = text != null ? text : "";
        if (shareText.trim().isEmpty()) {
            call.reject("Missing share text");
            return;
        }
        final String shareTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "Runic";

        activity.runOnUiThread(() -> {
            try {
                Intent textIntent = new Intent(Intent.ACTION_SEND);
                textIntent.setType("text/plain");
                textIntent.putExtra(Intent.EXTRA_TEXT, shareText);
                textIntent.putExtra(Intent.EXTRA_SUBJECT, shareTitle);
                textIntent.putExtra(Intent.EXTRA_TITLE, shareTitle);

                Intent chooser = Intent.createChooser(textIntent, shareTitle);
                chooser.putExtra(Intent.EXTRA_TITLE, shareTitle);
                activity.startActivity(chooser);

                JSObject result = new JSObject();
                result.put("shared", true);
                call.resolve(result);
            } catch (Exception e) {
                Log.e(TAG, "Failed to launch text share chooser", e);
                call.reject("Failed to open text share chooser", e);
            }
        });
    }

    @PluginMethod
    public void saveImageToGallery(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Context unavailable");
            return;
        }

        byte[] imageBytes = decodePngBytes(call);
        if (imageBytes == null) {
            return;
        }

        String rawFilename = call.getString("filename", "runic-result.png");
        String safeFilename = sanitizeFilename(rawFilename);

        try {
            Uri savedUri;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = context.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, safeFilename);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Runic");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);

                savedUri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (savedUri == null) {
                    call.reject("Failed to create MediaStore entry");
                    return;
                }
                try (OutputStream out = resolver.openOutputStream(savedUri)) {
                    if (out == null) {
                        resolver.delete(savedUri, null, null);
                        call.reject("Failed to open MediaStore output stream");
                        return;
                    }
                    out.write(imageBytes);
                    out.flush();
                } catch (Exception writeErr) {
                    resolver.delete(savedUri, null, null);
                    throw writeErr;
                }

                ContentValues completed = new ContentValues();
                completed.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(savedUri, completed, null, null);
            } else {
                File targetDir = new File(
                    Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                    "Runic"
                );
                if (!targetDir.exists() && !targetDir.mkdirs()) {
                    File appPictures = context.getExternalFilesDir(Environment.DIRECTORY_PICTURES);
                    targetDir = appPictures != null ? appPictures : context.getCacheDir();
                }
                File outFile = new File(targetDir, safeFilename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(imageBytes);
                    fos.flush();
                }
                MediaScannerConnection.scanFile(
                    context,
                    new String[] { outFile.getAbsolutePath() },
                    new String[] { "image/png" },
                    null
                );
                savedUri = Uri.fromFile(outFile);
            }

            JSObject result = new JSObject();
            result.put("saved", true);
            result.put("filename", safeFilename);
            result.put("uri", savedUri.toString());
            call.resolve(result);
        } catch (Exception e) {
            Log.e(TAG, "Failed to save share card PNG to gallery", e);
            call.reject("Failed to save image to gallery", e);
        }
    }

    private static byte[] decodePngBytes(PluginCall call) {
        String rawData = call.getString("dataUrl");
        if (rawData == null || rawData.isEmpty()) {
            rawData = call.getString("base64");
        }
        if (rawData == null || rawData.isEmpty()) {
            call.reject("Missing image data");
            return null;
        }

        String base64Payload = rawData.trim();
        int markerIdx = base64Payload.indexOf("base64,");
        if (markerIdx >= 0) {
            base64Payload = base64Payload.substring(markerIdx + "base64,".length());
        }

        byte[] imageBytes;
        try {
            imageBytes = Base64.decode(base64Payload, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid base64 image data", e);
            return null;
        }
        if (imageBytes == null || imageBytes.length == 0) {
            call.reject("Empty image data");
            return null;
        }
        return imageBytes;
    }

    private static String sanitizeFilename(String rawFilename) {
        if (rawFilename == null) {
            return "runic-result.png";
        }
        String sanitized = rawFilename.replaceAll("[^a-zA-Z0-9._-]", "_");
        while (sanitized.contains("..")) {
            sanitized = sanitized.replace("..", "_");
        }
        if (sanitized.isEmpty() || sanitized.startsWith(".")) {
            sanitized = "runic-result.png";
        }
        if (!sanitized.toLowerCase(Locale.US).endsWith(".png")) {
            sanitized = sanitized + ".png";
        }
        return sanitized;
    }
}
