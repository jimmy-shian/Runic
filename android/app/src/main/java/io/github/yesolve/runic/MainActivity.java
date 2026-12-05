package io.github.yesolve.runic;

import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.hardware.SensorManager;
import android.os.Bundle;
import android.provider.Settings;
import android.view.OrientationEventListener;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.ads.MobileAds;

public class MainActivity extends BridgeActivity {
    private OrientationEventListener portraitFlipListener;
    private int currentPortraitOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        setTheme(R.style.AppTheme_NoActionBar);
        EdgeToEdge.enable(
            this,
            SystemBarStyle.dark(Color.TRANSPARENT),
            SystemBarStyle.dark(Color.TRANSPARENT)
        );
        registerPlugin(StartupAdPlugin.class);
        registerPlugin(ShareCardPlugin.class);
        super.onCreate(savedInstanceState);
        new Thread(() -> MobileAds.initialize(getApplicationContext(), status -> {})).start();

        portraitFlipListener = new OrientationEventListener(this, SensorManager.SENSOR_DELAY_NORMAL) {
            @Override
            public void onOrientationChanged(int orientation) {
                if (orientation == ORIENTATION_UNKNOWN) {
                    return;
                }
                int targetOrientation;
                if (orientation >= 150 && orientation <= 210) {
                    targetOrientation = ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT;
                } else if (orientation >= 330 || orientation <= 30) {
                    targetOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
                } else {
                    return;
                }
                if (targetOrientation == currentPortraitOrientation) {
                    return;
                }
                if (!isAutoRotateEnabled()) {
                    return;
                }
                currentPortraitOrientation = targetOrientation;
                setRequestedOrientation(targetOrientation);
            }
        };
    }

    @Override
    public void onResume() {
        super.onResume();
        if (portraitFlipListener != null && portraitFlipListener.canDetectOrientation()) {
            portraitFlipListener.enable();
        }
    }

    @Override
    public void onPause() {
        if (portraitFlipListener != null) {
            portraitFlipListener.disable();
        }
        super.onPause();
    }

    private boolean isAutoRotateEnabled() {
        return Settings.System.getInt(
            getContentResolver(),
            Settings.System.ACCELEROMETER_ROTATION,
            0
        ) == 1;
    }
}
