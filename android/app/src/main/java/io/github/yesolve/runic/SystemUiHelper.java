package io.github.yesolve.runic;

import android.app.Activity;
import android.view.Window;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

/** 系統狀態列與導覽列全螢幕沉浸模式切換工具。 */
final class SystemUiHelper {

    private SystemUiHelper() {}

    /** 切換 Android 系統狀態列與導覽列顯隱（橫向／直向全螢幕沉浸模式）。 */
    static void setFullscreen(Activity activity, boolean enabled) {
        Window window = activity.getWindow();
        if (window == null) {
            return;
        }
        WindowInsetsControllerCompat controller =
            new WindowInsetsControllerCompat(window, window.getDecorView());
        controller.setSystemBarsBehavior(
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        if (enabled) {
            controller.hide(WindowInsetsCompat.Type.systemBars());
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars());
        }
    }
}
