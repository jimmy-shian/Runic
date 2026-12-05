package io.github.yesolve.runic;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.android.gms.ads.MediaContent;
import com.google.android.gms.ads.nativead.MediaView;
import com.google.android.gms.ads.nativead.NativeAd;
import com.google.android.gms.ads.nativead.NativeAdView;

/**
 * 程式化建立 AdMob Native Advanced 卡片（深色面板，貼合 6 個 App 的深色調性）。
 * 必須先註冊 asset views 再 setNativeAd，Google 才會記錄曝光與點擊。
 */
final class NativeAdCardFactory {

    /** 以 tag 標記需註冊成 NativeAdView asset 的子 view（advertiser / 星等），finalize 時統一登錄。 */
    private static final String TAG_ADVERTISER = "asset_advertiser";
    private static final String TAG_STARS = "asset_stars";

    private NativeAdCardFactory() {}

    /**
     * 依 compact 分流：橫幅（compact）用水平雙欄卡片（左 120×120dp MediaView，約 136dp 高）；
     * 開場（非 compact）用垂直大卡片（MediaView 140~220dp）。AdMob Native Advanced 要求 MediaView >= 120×120dp。
     */
    static NativeAdView buildNativeAdView(Activity activity, NativeAd ad, float widthDp, boolean compact) {
        if (compact) {
            return buildExpandedBannerAdView(activity, ad, widthDp);
        }
        return buildFullCardAdView(activity, ad, widthDp);
    }

    static LinearLayout createCardContainer(Activity activity, float density, int orientation, int padDp, int cornerDp) {
        LinearLayout card = new LinearLayout(activity);
        card.setOrientation(orientation);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#211B16"));
        bg.setStroke(dp(density, 1), Color.parseColor("#3D3126"));
        bg.setCornerRadius(dp(density, cornerDp));
        card.setBackground(bg);
        int pad = dp(density, padDp);
        card.setPadding(pad, pad, pad, pad);
        return card;
    }

    static Button createCtaButton(
        Activity activity,
        NativeAd ad,
        float density,
        int heightDp,
        int textSizeDp,
        int cornerDp,
        boolean fullWidth,
        int topMarginDp
    ) {
        Button cta = new Button(activity);
        cta.setText(TextUtils.isEmpty(ad.getCallToAction()) ? "瞭解更多" : ad.getCallToAction());
        cta.setTextColor(Color.parseColor("#14110E"));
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
        ctaBg.setColor(Color.parseColor("#F3EAD8"));
        ctaBg.setCornerRadius(dp(density, cornerDp));
        cta.setBackground(ctaBg);
        LinearLayout.LayoutParams ctaLp = new LinearLayout.LayoutParams(
            fullWidth ? LinearLayout.LayoutParams.MATCH_PARENT : LinearLayout.LayoutParams.WRAP_CONTENT,
            dp(density, heightDp));
        if (topMarginDp > 0) ctaLp.topMargin = dp(density, topMarginDp);
        cta.setLayoutParams(ctaLp);
        return cta;
    }

    /** 橫幅用水平雙欄卡片：左側 120×120dp MediaView + 右側文字與 CTA（約 136dp 高）。 */
    static NativeAdView buildExpandedBannerAdView(Activity activity, NativeAd ad, float widthDp) {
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

        TextView headlineView = createHeadlineView(activity, ad, density, 13, 4);
        if (headlineView != null) rightCol.addView(headlineView);

        TextView bodyView = createBodyView(activity, ad, density, 11, 1, 3, 0);
        if (bodyView != null) rightCol.addView(bodyView);

        Button cta = createCtaButton(activity, ad, density, 34, 12, 8, true, 6);
        rightCol.addView(cta);
        card.addView(rightCol);

        return finalizeNativeAdView(
            activity,
            card,
            Math.round(widthDp * density),
            ViewGroup.LayoutParams.WRAP_CONTENT,
            mediaView,
            null,
            headlineView,
            bodyView,
            cta,
            ad
        );
    }

    static NativeAdView buildCompactStripAdView(Activity activity, NativeAd ad, float widthDp) {
        float density = activity.getResources().getDisplayMetrics().density;
        LinearLayout card = createCardContainer(activity, density, LinearLayout.HORIZONTAL, 6, 8);
        card.setGravity(Gravity.CENTER_VERTICAL);

        ImageView iconView = null;
        if (ad.getIcon() != null && ad.getIcon().getDrawable() != null) {
            iconView = new ImageView(activity);
            iconView.setImageDrawable(ad.getIcon().getDrawable());
            iconView.setScaleType(ImageView.ScaleType.CENTER_CROP);
            int iconSize = dp(density, 36);
            LinearLayout.LayoutParams iconLp = new LinearLayout.LayoutParams(iconSize, iconSize);
            iconLp.rightMargin = dp(density, 8);
            iconView.setLayoutParams(iconLp);
            card.addView(iconView);
        }

        LinearLayout centerCol = new LinearLayout(activity);
        centerCol.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams centerLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        centerLp.rightMargin = dp(density, 8);
        centerCol.setLayoutParams(centerLp);

        centerCol.addView(createBadgeRow(activity, ad, density));

        TextView headlineView = createHeadlineView(activity, ad, density, 12, 2);
        if (headlineView != null) {
            headlineView.setMaxLines(1);
            centerCol.addView(headlineView);
        }
        card.addView(centerCol);

        Button cta = createCtaButton(activity, ad, density, 32, 11, 6, false, 0);
        card.addView(cta);

        return finalizeNativeAdView(
            activity,
            card,
            Math.round(widthDp * density),
            ViewGroup.LayoutParams.WRAP_CONTENT,
            null,
            iconView,
            headlineView,
            null,
            cta,
            ad
        );
    }

    /** 開場大卡片（>= 180dp 或未指定高度）：完整垂直卡片排版。 */
    static NativeAdView buildFullCardAdView(Activity activity, NativeAd ad, float widthDp) {
        float density = activity.getResources().getDisplayMetrics().density;
        LinearLayout card = createCardContainer(activity, density, LinearLayout.VERTICAL, 12, 14);
        card.addView(createBadgeRow(activity, ad, density));

        // 媒體視覺
        MediaView mediaView = null;
        MediaContent mediaContent = ad.getMediaContent();
        if (mediaContent != null) {
            float inner = widthDp - 24f;
            float ratio = mediaContent.getAspectRatio() > 0f ? mediaContent.getAspectRatio() : 1.77f;
            int mediaHeight = Math.max(dp(density, 140), Math.min(dp(density, 220), Math.round((inner / ratio) * density)));
            mediaView = new MediaView(activity);
            LinearLayout.LayoutParams mediaLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, mediaHeight);
            mediaLp.topMargin = dp(density, 10);
            mediaView.setLayoutParams(mediaLp);
            card.addView(mediaView);
        }

        TextView headlineView = createHeadlineView(activity, ad, density, 15, 10);
        if (headlineView != null) card.addView(headlineView);

        TextView bodyView = createBodyView(activity, ad, density, 12, 3, 6, 2);
        if (bodyView != null) card.addView(bodyView);

        if (ad.getStarRating() != null && ad.getStarRating() > 0) {
            TextView stars = new TextView(activity);
            stars.setText("★ " + ad.getStarRating());
            stars.setTextColor(Color.parseColor("#F3EAD8"));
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
            null,
            headlineView,
            bodyView,
            cta,
            ad
        );
    }

    private static TextView createAdBadge(Activity activity, float density) {
        TextView badge = new TextView(activity);
        badge.setText("廣告");
        badge.setTextColor(Color.parseColor("#CBBFA9"));
        badge.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 10);
        badge.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable badgeBg = new GradientDrawable();
        badgeBg.setColor(Color.parseColor("#27211B"));
        badgeBg.setStroke(dp(density, 1), Color.parseColor("#433629"));
        badgeBg.setCornerRadius(dp(density, 4));
        badge.setBackground(badgeBg);
        badge.setPadding(dp(density, 6), dp(density, 2), dp(density, 6), dp(density, 2));
        badge.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return badge;
    }

    private static LinearLayout createBadgeRow(Activity activity, NativeAd ad, float density) {
        LinearLayout row = new LinearLayout(activity);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setLayoutParams(new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        row.addView(createAdBadge(activity, density));

        if (!TextUtils.isEmpty(ad.getAdvertiser())) {
            TextView advertiser = new TextView(activity);
            advertiser.setText(ad.getAdvertiser());
            advertiser.setTextColor(Color.parseColor("#9B8D7A"));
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

    private static TextView createHeadlineView(Activity activity, NativeAd ad, float density, int textSizeDp, int topMarginDp) {
        if (TextUtils.isEmpty(ad.getHeadline())) {
            return null;
        }
        TextView headlineView = new TextView(activity);
        headlineView.setText(ad.getHeadline());
        headlineView.setTextColor(Color.parseColor("#F3EAD8"));
        headlineView.setTextSize(TypedValue.COMPLEX_UNIT_DIP, textSizeDp);
        headlineView.setTypeface(Typeface.DEFAULT_BOLD);
        headlineView.setMaxLines(2);
        headlineView.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams hLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        hLp.topMargin = dp(density, topMarginDp);
        headlineView.setLayoutParams(hLp);
        return headlineView;
    }

    private static TextView createBodyView(
        Activity activity,
        NativeAd ad,
        float density,
        int textSizeDp,
        int maxLines,
        int topMarginDp,
        int lineSpacingDp
    ) {
        if (TextUtils.isEmpty(ad.getBody())) {
            return null;
        }
        TextView bodyView = new TextView(activity);
        bodyView.setText(ad.getBody());
        bodyView.setTextColor(Color.parseColor("#CBBFA9"));
        bodyView.setTextSize(TypedValue.COMPLEX_UNIT_DIP, textSizeDp);
        bodyView.setMaxLines(maxLines);
        bodyView.setEllipsize(TextUtils.TruncateAt.END);
        if (lineSpacingDp > 0) {
            bodyView.setLineSpacing(dp(density, lineSpacingDp), 1f);
        }
        LinearLayout.LayoutParams bLp = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        bLp.topMargin = dp(density, topMarginDp);
        bodyView.setLayoutParams(bLp);
        return bodyView;
    }

    private static NativeAdView finalizeNativeAdView(
        Activity activity,
        View card,
        int cardWidthPx,
        int cardHeightPx,
        MediaView mediaView,
        ImageView iconView,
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
        if (iconView != null) adView.setIconView(iconView);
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

    private static int dp(float density, int value) {
        return Math.round(value * density);
    }
}
