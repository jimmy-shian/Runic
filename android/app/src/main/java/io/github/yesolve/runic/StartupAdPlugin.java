package io.github.yesolve.runic;

import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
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
import com.google.android.gms.ads.MediaContent;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.nativead.MediaView;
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
    /** 以 tag 標記需註冊成 NativeAdView asset 的子 view（advertiser / 星等），finalize 時統一登錄。 */
    private static final String TAG_ADVERTISER = "asset_advertiser";
    private static final String TAG_STARS = "asset_stars";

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
        // 橫幅槽矮於 128dp（例如 56dp 條狀）放不下 120dp MediaView：只嘗試 320x50 Banner AdView。
        final boolean bannerOnly = compact && h > 0 && h < MIN_COMPACT_NATIVE_HEIGHT_DP;
        final boolean bannerFits = w >= AdSize.BANNER.getWidth();
        if (bannerOnly && !bannerFits) {
            Log.i(TAG, "slot too small for 320x50 Banner AdView, skip: widthDp=" + w + " heightDp=" + h);
            resolveLoaded(call, false);
            return;
        }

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
            if (settled.get() || generation != loadGeneration.get() || activity.isFinishing()) return;

            if (bannerOnly) {
                Log.i(TAG, "compact slot heightDp=" + h + " < " + MIN_COMPACT_NATIVE_HEIGHT_DP + ", loading Banner AdView directly");
                loadBannerAdView(activity, call, adUnitId, (float) x, (float) y, (float) w, (float) h,
                    generation, settled, handler, timeout);
                return;
            }

            AdLoader loader = new AdLoader.Builder(activity, adUnitId)
                .forNativeAd(ad -> {
                    if (!settled.compareAndSet(false, true)) { ad.destroy(); return; }
                    handler.removeCallbacks(timeout);
                    if (generation != loadGeneration.get()) { ad.destroy(); resolveLoaded(call, false); return; }
                    if (activity.isFinishing()) { ad.destroy(); resolveLoaded(call, false); return; }
                    // 開場維持 NvidiaPatch 對齊的垂直卡片（寬度至少 240dp）；橫幅用槽實際寬度（已確認 >= 240dp）。
                    float widthDp = compact ? (float) w : (float) Math.max(MIN_NATIVE_WIDTH_DP, w);
                    NativeAdView adView = buildNativeAdView(activity, ad, widthDp, compact);
                    float density = activity.getResources().getDisplayMetrics().density;
                    adView.measure(
                        View.MeasureSpec.makeMeasureSpec(Math.round(widthDp * density), View.MeasureSpec.EXACTLY),
                        View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
                    int heightDp = Math.round(adView.getMeasuredHeight() / density);
                    Log.i(TAG, "NativeAd loaded: unit=" + adUnitId + " compact=" + compact
                        + " widthDp=" + widthDp + " heightDp=" + heightDp + " slotHeightDp=" + h
                        + " headline=" + ad.getHeadline());
                    if (compact && h > 0 && heightDp > Math.round(h) + 2) {
                        Log.w(TAG, "native card heightDp=" + heightDp + " exceeds slot heightDp=" + h + ", skip to avoid overflow");
                        ad.destroy();
                        resolveLoaded(call, false);
                        return;
                    }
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

    /**
     * 程式化建立 NativeAdView 卡片（深色面板，貼合 6 個 App 的深色調性）。
     * 必須先註冊 asset views 再 setNativeAd，Google 才會記錄曝光與點擊。
     * 依 compact 分流：橫幅（compact）用水平雙欄卡片（左 120×120dp MediaView，約 136dp 高）；
     * 開場（非 compact）用垂直大卡片（MediaView 140~220dp）。AdMob Native Advanced 要求 MediaView >= 120×120dp。
     */
    private NativeAdView buildNativeAdView(Activity activity, NativeAd ad, float widthDp, boolean compact) {
        if (compact) {
            return buildExpandedBannerAdView(activity, ad, widthDp);
        }
        return buildFullCardAdView(activity, ad, widthDp);
    }

    private LinearLayout createCardContainer(Activity activity, float density, int orientation, int padDp, int cornerDp) {
        LinearLayout card = new LinearLayout(activity);
        card.setOrientation(orientation);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#111827"));
        bg.setCornerRadius(dp(density, cornerDp));
        card.setBackground(bg);
        int pad = dp(density, padDp);
        card.setPadding(pad, pad, pad, pad);
        return card;
    }

    private TextView createAdBadge(Activity activity, float density) {
        TextView badge = new TextView(activity);
        badge.setText("廣告");
        badge.setTextColor(Color.WHITE);
        badge.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 10);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(Color.parseColor("#374151"));
        badgeBg.setCornerRadius(dp(density, 4));
        badge.setBackground(badgeBg);
        badge.setPadding(dp(density, 6), dp(density, 2), dp(density, 6), dp(density, 2));
        badge.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return badge;
    }

    private LinearLayout createBadgeRow(Activity activity, NativeAd ad, float density) {
        LinearLayout row = new LinearLayout(activity);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        row.addView(createAdBadge(activity, density));

        if (!TextUtils.isEmpty(ad.getAdvertiser())) {
            TextView advertiser = new TextView(activity);
            advertiser.setText(ad.getAdvertiser());
            advertiser.setTextColor(Color.parseColor("#9CA3AF"));
            advertiser.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 11);
            advertiser.setMaxLines(1);
            advertiser.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams advLp = new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
            advLp.leftMargin = dp(density, 8);
            advertiser.setLayoutParams(advLp);
            advertiser.setTag(TAG_ADVERTISER);
            row.addView(advertiser);
        }
        return row;
    }

    private Button createCtaButton(Activity activity, NativeAd ad, float density, int heightDp, int textSizeDp, int cornerDp, boolean fullWidth, int topMarginDp) {
        Button cta = new Button(activity);
        cta.setText(TextUtils.isEmpty(ad.getCallToAction()) ? "瞭解更多" : ad.getCallToAction());
        cta.setTextColor(Color.WHITE);
        cta.setAllCaps(false);
        cta.setTextSize(TypedValue.COMPLEX_UNIT_DIP, textSizeDp);
        cta.setTypeface(Typeface.DEFAULT_BOLD);
        cta.setStateListAnimator(null);
        cta.setMinWidth(0);
        cta.setMinimumWidth(0);
        cta.setMinHeight(0);
        cta.setMinimumHeight(0);
        if (!fullWidth) {
            cta.setPadding(dp(density, 10), 0, dp(density, 10), 0);
        }
        GradientDrawable ctaBg = new GradientDrawable();
        ctaBg.setColor(Color.parseColor("#2563EB"));
        ctaBg.setCornerRadius(dp(density, cornerDp));
        cta.setBackground(ctaBg);
        LinearLayout.LayoutParams ctaLp = new LinearLayout.LayoutParams(
            fullWidth ? LinearLayout.LayoutParams.MATCH_PARENT : LinearLayout.LayoutParams.WRAP_CONTENT,
            dp(density, heightDp));
        if (topMarginDp > 0) ctaLp.topMargin = dp(density, topMarginDp);
        cta.setLayoutParams(ctaLp);
        return cta;
    }

    private NativeAdView finalizeNativeAdView(
        Activity activity,
        View card,
        int cardWidthPx,
        int cardHeightPx,
        MediaView mediaView,
        TextView headlineView,
        TextView bodyView,
        Button cta,
        NativeAd ad
    ) {
        NativeAdView adView = new NativeAdView(activity);
        // 卡片鋪滿 NativeAdView（寬度 MATCH_PARENT）：所有 asset 邊界都必須落在 NativeAdView 內，否則 AdMob 驗證器會報錯
        card.setLayoutParams(new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, cardHeightPx));
        adView.addView(card);

        // 註冊資產 views（曝光/點擊歸因必需），順序：先註冊後 setNativeAd
        if (mediaView != null) adView.setMediaView(mediaView);
        if (headlineView != null) adView.setHeadlineView(headlineView);
        if (bodyView != null) adView.setBodyView(bodyView);
        View advertiserView = card.findViewWithTag(TAG_ADVERTISER);
        if (advertiserView != null) adView.setAdvertiserView(advertiserView);
        View starsView = card.findViewWithTag(TAG_STARS);
        if (starsView != null) adView.setStarRatingView(starsView);
        adView.setCallToActionView(cta);
        adView.setNativeAd(ad);
        return adView;
    }

    /** 橫幅用水平雙欄卡片：左側 120×120dp MediaView + 右側文字與 CTA（約 136dp 高）。 */
    private NativeAdView buildExpandedBannerAdView(Activity activity, NativeAd ad, float widthDp) {
        float density = activity.getResources().getDisplayMetrics().density;
        LinearLayout card = createCardContainer(activity, density, LinearLayout.HORIZONTAL, 8, 12);
        card.setGravity(Gravity.CENTER_VERTICAL);

        MediaView mediaView = null;
        if (ad.getMediaContent() != null) {
            mediaView = new MediaView(activity);
            int mediaSide = dp(density, 120);
            mediaView.setLayoutParams(new LinearLayout.LayoutParams(mediaSide, mediaSide));
            card.addView(mediaView);
        }

        LinearLayout rightCol = new LinearLayout(activity);
        rightCol.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams rightLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        if (mediaView != null) rightLp.leftMargin = dp(density, 10);
        rightCol.setLayoutParams(rightLp);

        rightCol.addView(createBadgeRow(activity, ad, density));

        TextView headlineView = null;
        TextView bodyView = null;

        if (!TextUtils.isEmpty(ad.getHeadline())) {
            headlineView = new TextView(activity);
            headlineView.setText(ad.getHeadline());
            headlineView.setTextColor(Color.WHITE);
            headlineView.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 13);
            headlineView.setTypeface(Typeface.DEFAULT_BOLD);
            headlineView.setMaxLines(2);
            headlineView.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams hLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            hLp.topMargin = dp(density, 4);
            headlineView.setLayoutParams(hLp);
            rightCol.addView(headlineView);
        }

        if (!TextUtils.isEmpty(ad.getBody())) {
            bodyView = new TextView(activity);
            bodyView.setText(ad.getBody());
            bodyView.setTextColor(Color.parseColor("#D1D5DB"));
            bodyView.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 11);
            bodyView.setMaxLines(1);
            bodyView.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            bLp.topMargin = dp(density, 3);
            bodyView.setLayoutParams(bLp);
            rightCol.addView(bodyView);
        }

        Button cta = createCtaButton(activity, ad, density, 34, 12, 8, true, 6);
        rightCol.addView(cta);
        card.addView(rightCol);

        return finalizeNativeAdView(
            activity,
            card,
            Math.round(widthDp * density),
            ViewGroup.LayoutParams.WRAP_CONTENT,
            mediaView,
            headlineView,
            bodyView,
            cta,
            ad
        );
    }

    /** 開場大卡片（>= 180dp 或未指定高度）：完整垂直卡片排版。 */
    private NativeAdView buildFullCardAdView(Activity activity, NativeAd ad, float widthDp) {
        float density = activity.getResources().getDisplayMetrics().density;
        LinearLayout card = createCardContainer(activity, density, LinearLayout.VERTICAL, 12, 14);
        card.addView(createBadgeRow(activity, ad, density));

        // 媒體視覺
        MediaView mediaView = null;
        TextView headlineView = null;
        TextView bodyView = null;
        MediaContent mediaContent = ad.getMediaContent();
        if (mediaContent != null) {
            float inner = widthDp - 24f;
            float ratio = mediaContent.getAspectRatio() > 0f ? mediaContent.getAspectRatio() : 1.77f;
            int mediaHeight = (int) Math.max(dp(density, 140), Math.min(dp(density, 220), inner / ratio));
            mediaView = new MediaView(activity);
            LinearLayout.LayoutParams mediaLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, mediaHeight);
            mediaLp.topMargin = dp(density, 10);
            mediaView.setLayoutParams(mediaLp);
            card.addView(mediaView);
        }

        if (!TextUtils.isEmpty(ad.getHeadline())) {
            headlineView = new TextView(activity);
            headlineView.setText(ad.getHeadline());
            headlineView.setTextColor(Color.WHITE);
            headlineView.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 15);
            headlineView.setTypeface(Typeface.DEFAULT_BOLD);
            headlineView.setMaxLines(2);
            headlineView.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout.LayoutParams hLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            hLp.topMargin = dp(density, 10);
            headlineView.setLayoutParams(hLp);
            card.addView(headlineView);
        }

        if (!TextUtils.isEmpty(ad.getBody())) {
            bodyView = new TextView(activity);
            bodyView.setText(ad.getBody());
            bodyView.setTextColor(Color.parseColor("#D1D5DB"));
            bodyView.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 12);
            bodyView.setMaxLines(3);
            bodyView.setEllipsize(TextUtils.TruncateAt.END);
            bodyView.setLineSpacing(dp(density, 2), 1f);
            LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            bLp.topMargin = dp(density, 6);
            bodyView.setLayoutParams(bLp);
            card.addView(bodyView);
        }

        if (ad.getStarRating() != null && ad.getStarRating() > 0) {
            TextView stars = new TextView(activity);
            stars.setText("★ " + ad.getStarRating());
            stars.setTextColor(Color.parseColor("#FBBF24"));
            stars.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 12);
            LinearLayout.LayoutParams sLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            sLp.topMargin = dp(density, 6);
            stars.setLayoutParams(sLp);
            stars.setTag(TAG_STARS);
            card.addView(stars);
        }

        Button cta = createCtaButton(activity, ad, density, 42, 13, 10, true, 12);
        card.addView(cta);

        return finalizeNativeAdView(
            activity,
            card,
            Math.round(widthDp * density),
            ViewGroup.LayoutParams.WRAP_CONTENT,
            mediaView,
            headlineView,
            bodyView,
            cta,
            ad
        );
    }

    private int dp(float density, int value) {
        return Math.round(value * density);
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
