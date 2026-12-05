package io.github.yesolve.runic;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.annotation.NonNull;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.ads.AdListener;
import com.google.android.gms.ads.AdLoader;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.AdSize;
import com.google.android.gms.ads.AdView;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdView;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * 原生進階 (Native Advanced) 開場廣告。
 *
 * 網頁 SplashAd 先畫好自己的設計畫面，量出廣告槽的位置（css px = dp），
 * 再呼叫 showNativeAt 通知本 plugin；本 plugin 以 AdLoader 載入 NativeAd，
 * 在該位置上方放一顆原生 NativeAdView 卡片，讓「設計畫面」與
 * 「真正的 Google 廣告」合為同一層、同一個體驗（不再有第二層全螢幕蓋版）。
 */
@CapacitorPlugin(name = "StartupAd")
public class StartupAdPlugin extends Plugin {

    private static final String TAG = "StartupAd";
    private static final long LOAD_TIMEOUT_MS = 8000L;
    /** 原生廣告最小寬度（dp）：窄於此值的橫幅槽（橫向邊欄）不放原生層，避免溢出到棋盤。 */
    private static final float MIN_NATIVE_WIDTH_DP = 240f;
    /** 水平緊湊原生卡片（120dp MediaView + 8dp 上下內距）所需最小槽高（dp）；更矮的槽改用 Banner AdView。 */
    private static final float MIN_COMPACT_NATIVE_HEIGHT_DP = 128f;
    /** 開場大卡片（垂直 NativeAdView）的最小槽高（dp）。 */
    private static final float SPLASH_MIN_HEIGHT_DP = 220f;

    private FrameLayout overlayRoot;
    private View nativeAdView;
    private NativeAd currentAd;
    /** Banner AdView 後備（320x50）：以 container 包住並置中於廣告槽。 */
    private AdView bannerAdView;

    /**
     * 每次 showNativeAt／hideNative 遞增；用來作廢仍在載入中的請求，
     * 避免開場已關閉後才填入的廣告自行放上畫面。
     */
    private final AtomicInteger loadGeneration = new AtomicInteger(0);

    @PluginMethod
    public void showNativeAt(PluginCall call) {
        String adUnitId = call.getString("adUnitId", "").trim();
        double x = call.getDouble("x", 0d);
        double y = call.getDouble("y", 0d);
        double w = call.getDouble("width", 320d);
        double h = call.getDouble("height", 0d);
        final boolean compact = call.getBoolean("compact", false);
        Activity activity = getActivity();
        if (adUnitId.isEmpty() || activity == null || activity.isFinishing()) {
            resolveLoaded(call, false);
            return;
        }
        // 橫幅（compact）槽窄於 240dp（例如橫向邊欄）：不放原生層，避免溢出到 6x6 棋盤。
        if (compact && w < MIN_NATIVE_WIDTH_DP) {
            Log.i(TAG, "banner slot too narrow, skip native overlay: widthDp=" + w + " heightDp=" + h);
            resolveLoaded(call, false);
            return;
        }
        final boolean compactStrip = compact && h > 0 && h < MIN_COMPACT_NATIVE_HEIGHT_DP;
        final boolean bannerFits = w >= AdSize.BANNER.getWidth();

        call.setKeepAlive(true);
        final int generation = loadGeneration.incrementAndGet();
        Handler handler = new Handler(Looper.getMainLooper());
        AtomicBoolean settled = new AtomicBoolean(false);
        Runnable timeout = () -> {
            if (settled.compareAndSet(false, true)) {
                resolveLoaded(call, false);
            }
        };
        handler.postDelayed(timeout, LOAD_TIMEOUT_MS);

        activity.runOnUiThread(() -> MobileAds.initialize(activity, status -> {
            if (generation != loadGeneration.get() || activity.isFinishing()) {
                if (settled.compareAndSet(false, true)) {
                    handler.removeCallbacks(timeout);
                    resolveLoaded(call, false);
                }
                return;
            }
            if (settled.get()) return;

            AdLoader loader = new AdLoader.Builder(activity, adUnitId)
                .forNativeAd(ad -> {
                    if (settled.get()) { ad.destroy(); return; }
                    if (generation != loadGeneration.get() || activity.isFinishing()) {
                        ad.destroy();
                        if (settled.compareAndSet(false, true)) {
                            handler.removeCallbacks(timeout);
                            resolveLoaded(call, false);
                        }
                        return;
                    }
                    float widthDp = compact ? (float) w : (float) Math.max(MIN_NATIVE_WIDTH_DP, w);
                    if (compactStrip && ad.getMediaContent() != null && ad.getMediaContent().hasVideoContent()) {
                        ad.destroy();
                        if (bannerFits) {
                            loadBannerAdView(activity, call, adUnitId, (float) x, (float) y, (float) w, (float) h,
                                generation, settled, handler, timeout);
                        } else if (settled.compareAndSet(false, true)) {
                            handler.removeCallbacks(timeout);
                            resolveLoaded(call, false);
                        }
                        return;
                    }
                    NativeAdView adView = compactStrip
                        ? NativeAdCardFactory.buildCompactStripAdView(activity, ad, widthDp)
                        : NativeAdCardFactory.buildNativeAdView(activity, ad, widthDp, compact);
                    float density = activity.getResources().getDisplayMetrics().density;
                    adView.measure(
                        View.MeasureSpec.makeMeasureSpec(Math.round(widthDp * density), View.MeasureSpec.EXACTLY),
                        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
                    int heightDp = Math.round(adView.getMeasuredHeight() / density);
                    Log.i(TAG, "NativeAd loaded: unit=" + adUnitId + " compact=" + compact
                        + " widthDp=" + widthDp + " heightDp=" + heightDp + " slotHeightDp=" + h
                        + " headline=" + ad.getHeadline());
                    if (compact && h > 0 && heightDp > Math.round(h) + 4) {
                        ad.destroy();
                        if (bannerFits) {
                            Log.w(TAG, "native card heightDp=" + heightDp + " exceeds slot heightDp=" + h
                                + ", falling back to Banner AdView");
                            loadBannerAdView(activity, call, adUnitId, (float) x, (float) y, (float) w, (float) h,
                                generation, settled, handler, timeout);
                        } else if (settled.compareAndSet(false, true)) {
                            Log.w(TAG, "native card heightDp=" + heightDp + " exceeds slot heightDp=" + h + ", skip to avoid overflow");
                            handler.removeCallbacks(timeout);
                            resolveLoaded(call, false);
                        }
                        return;
                    }
                    if (!settled.compareAndSet(false, true)) { ad.destroy(); return; }
                    handler.removeCallbacks(timeout);
                    boolean placed = attachOverlay(activity, ad, adView, (float) x, (float) y, widthDp);
                    resolveLoaded(call, placed, placed ? heightDp : 0);
                })
                .withAdListener(new AdListener() {
                    @Override
                    public void onAdFailedToLoad(@NonNull LoadAdError error) {
                        int code = error.getCode();
                        Log.w(TAG, "NativeAd failed: unit=" + adUnitId + " code=" + code + " domain=" + error.getDomain() + " msg=" + error.getMessage());
                        // 橫幅單元若不是原生格式會回 code=3（格式不符／無填充）：改試 320x50 Banner AdView。
                        if (compact && bannerFits
                            && (code == AdRequest.ERROR_CODE_NO_FILL || code == AdRequest.ERROR_CODE_INVALID_REQUEST)
                            && !settled.get() && generation == loadGeneration.get() && !activity.isFinishing()) {
                            Log.i(TAG, "NativeAd code=" + code + ", falling back to Banner AdView");
                            loadBannerAdView(activity, call, adUnitId, (float) x, (float) y, (float) w, (float) h,
                                generation, settled, handler, timeout);
                            return;
                        }
                        if (settled.compareAndSet(false, true)) {
                            handler.removeCallbacks(timeout);
                            resolveLoaded(call, false);
                        }
                    }
                })
                .build();
            loader.loadAd(new AdRequest.Builder().build());
        }));
    }

    /** 以 320x50 Banner AdView 作為橫幅後備：置中於廣告槽內，並明確記錄載入結果。 */
    private void loadBannerAdView(
        Activity activity,
        PluginCall call,
        String adUnitId,
        float xDp,
        float yDp,
        float slotWidthDp,
        float slotHeightDp,
        int generation,
        AtomicBoolean settled,
        Handler handler,
        Runnable timeout
    ) {
        AdView adView = new AdView(activity);
        adView.setAdUnitId(adUnitId);
        adView.setAdSize(AdSize.BANNER);
        adView.setAdListener(new AdListener() {
            @Override
            public void onAdLoaded() {
                if (!settled.compareAndSet(false, true)) { adView.destroy(); return; }
                handler.removeCallbacks(timeout);
                if (generation != loadGeneration.get() || activity.isFinishing()) {
                    adView.destroy();
                    resolveLoaded(call, false);
                    return;
                }
                Log.i(TAG, "Banner AdView loaded: unit=" + adUnitId + " size=" + AdSize.BANNER
                    + " slotWidthDp=" + slotWidthDp + " slotHeightDp=" + slotHeightDp);
                float containerH = Math.max(slotHeightDp, (float) AdSize.BANNER.getHeight());
                boolean placed = attachBannerOverlay(activity, adView, xDp, yDp, slotWidthDp, containerH);
                resolveLoaded(call, placed, placed ? Math.round(containerH) : 0);
            }

            @Override
            public void onAdFailedToLoad(@NonNull LoadAdError error) {
                Log.w(TAG, "Banner AdView failed: unit=" + adUnitId + " code=" + error.getCode()
                    + " domain=" + error.getDomain() + " msg=" + error.getMessage());
                adView.destroy();
                if (settled.compareAndSet(false, true)) {
                    handler.removeCallbacks(timeout);
                    resolveLoaded(call, false);
                }
            }
        });
        adView.loadAd(new AdRequest.Builder().build());
    }

    @PluginMethod
    public void hideNative(PluginCall call) {
        // 作廢仍在載入中的請求：開場已關閉時，延遲填入的廣告不可再自行放上畫面。
        loadGeneration.incrementAndGet();
        Activity activity = getActivity();
        if (activity != null && !activity.isFinishing()) {
            activity.runOnUiThread(this::hideOverlayInternal);
        }
        call.resolve();
    }

    @PluginMethod
    public void moveNativeAt(PluginCall call) {
        double x = call.getDouble("x", 0d);
        double y = call.getDouble("y", 0d);
        boolean visible = call.getBoolean("visible", true);
        double slotW = call.getDouble("width", 0d);
        double slotH = call.getDouble("height", 0d);
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.resolve();
            return;
        }
        float density = activity.getResources().getDisplayMetrics().density;
        final int leftMargin = Math.round((float) x * density);
        final int topMargin = Math.round((float) y * density);
        activity.runOnUiThread(() -> {
            View adView = nativeAdView;
            FrameLayout root = overlayRoot;
            if (root == null || adView == null) {
                call.resolve();
                return;
            }
            ViewGroup.LayoutParams lp = adView.getLayoutParams();
            if (lp instanceof FrameLayout.LayoutParams) {
                ((FrameLayout.LayoutParams) lp).leftMargin = leftMargin;
                ((FrameLayout.LayoutParams) lp).topMargin = topMargin;
                // Banner AdView 容器：槽尺寸改變（旋轉／全螢幕）時同步調整，AdView 以 gravity 置中於容器內。
                if (bannerAdView != null && slotW > 0d) {
                    lp.width = Math.round((float) slotW * density);
                    if (slotH > 0d) {
                        lp.height = Math.round((float) Math.max(slotH, (double) AdSize.BANNER.getHeight()) * density);
                    }
                }
                adView.setLayoutParams(lp);
            }
            root.setVisibility(visible ? View.VISIBLE : View.INVISIBLE);
            call.resolve();
        });
    }

    /** 切換 Android 系統狀態列與導覽列顯隱（橫向／直向全螢幕沉浸模式）。 */
    @PluginMethod
    public void setFullscreen(PluginCall call) {
        final boolean enabled = call.getBoolean("enabled", false);
        Activity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.resolve();
            return;
        }
        activity.runOnUiThread(() -> {
            SystemUiHelper.setFullscreen(activity, enabled);
            call.resolve();
        });
    }

    /** 舊 API：保留相容（開場已改為原生進階合一，此方法不再被呼叫）。 */
    @PluginMethod
    public void showAppOpen(PluginCall call) {
        resolveShown(call, false);
    }

    // ------------------------------------------------------------------ //

    private boolean attachOverlay(Activity activity, NativeAd ad, NativeAdView adView, float xDp, float yDp, float widthDp) {
        hideOverlayInternal();
        ViewGroup content = activity.findViewById(android.R.id.content);
        if (content == null || adView.getParent() != null) {
            ad.destroy();
            return false;
        }
        float density = activity.getResources().getDisplayMetrics().density;
        // 程式化建立的 view 沒有預設 LayoutParams，必須明確建立 FrameLayout.LayoutParams
        FrameLayout.LayoutParams adLp = new FrameLayout.LayoutParams(
            Math.round(widthDp * density), ViewGroup.LayoutParams.WRAP_CONTENT);
        adLp.leftMargin = Math.round(xDp * density);
        adLp.topMargin = Math.round(yDp * density);
        adView.setLayoutParams(adLp);

        FrameLayout root = new FrameLayout(activity);
        root.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(adView);
        content.addView(root);

        overlayRoot = root;
        nativeAdView = adView;
        currentAd = ad;
        return true;
    }

    /** 把 Banner AdView 以固定寬高（置中）放進與廣告槽同尺寸的容器，再疊在 WebView 上。 */
    private boolean attachBannerOverlay(Activity activity, AdView adView, float xDp, float yDp, float slotWidthDp, float slotHeightDp) {
        hideOverlayInternal();
        ViewGroup content = activity.findViewById(android.R.id.content);
        if (content == null || adView.getParent() != null) {
            adView.destroy();
            return false;
        }
        float density = activity.getResources().getDisplayMetrics().density;
        FrameLayout container = new FrameLayout(activity);
        FrameLayout.LayoutParams containerLp = new FrameLayout.LayoutParams(
            Math.round(slotWidthDp * density), Math.round(slotHeightDp * density));
        containerLp.leftMargin = Math.round(xDp * density);
        containerLp.topMargin = Math.round(yDp * density);
        container.setLayoutParams(containerLp);

        FrameLayout.LayoutParams adLp = new FrameLayout.LayoutParams(
            AdSize.BANNER.getWidthInPixels(activity), AdSize.BANNER.getHeightInPixels(activity), Gravity.CENTER);
        adView.setLayoutParams(adLp);
        container.addView(adView);

        FrameLayout root = new FrameLayout(activity);
        root.setLayoutParams(new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(container);
        content.addView(root);

        overlayRoot = root;
        nativeAdView = container;
        bannerAdView = adView;
        return true;
    }

    @Override
    protected void handleOnDestroy() {
        loadGeneration.incrementAndGet();
        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(this::hideOverlayInternal);
        } else {
            hideOverlayInternal();
        }
        super.handleOnDestroy();
    }

    private void hideOverlayInternal() {
        if (currentAd != null) {
            NativeAd ad = currentAd;
            currentAd = null;
            try { ad.destroy(); } catch (Exception ignored) {}
        }
        if (bannerAdView != null) {
            AdView banner = bannerAdView;
            bannerAdView = null;
            try { banner.destroy(); } catch (Exception ignored) {}
        }
        nativeAdView = null;
        if (overlayRoot != null) {
            ViewGroup parent = (ViewGroup) overlayRoot.getParent();
            if (parent != null) parent.removeView(overlayRoot);
            overlayRoot = null;
        }
    }

    private void resolveLoaded(PluginCall call, boolean loaded) {
        resolveLoaded(call, loaded, 0);
    }

    private void resolveLoaded(PluginCall call, boolean loaded, int heightDp) {
        JSObject result = new JSObject();
        result.put("loaded", loaded);
        result.put("height", heightDp);
        call.resolve(result);
    }

    private void resolveShown(PluginCall call, boolean shown) {
        JSObject result = new JSObject();
        result.put("shown", shown);
        call.resolve(result);
    }
}
