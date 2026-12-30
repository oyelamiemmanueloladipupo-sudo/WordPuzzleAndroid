
package com.oyelami.wordpuzzle;

import android.app.Activity;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.NonNull;
import androidx.webkit.WebViewAssetLoader;

import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.MobileAds;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

public class MainActivity extends Activity {

    private static final String TAG = "WordPuzzleAds";
    private static final String APP_ASSET_HOST =
            "appassets.androidplatform.net";

    private static final long REWARDED_LOAD_TIMEOUT_MS = 15000L;

    // Existing production AdMob ad-unit IDs.
    private static final String INTERSTITIAL_AD_UNIT_ID =
            "ca-app-pub-3536462435818120/9153081534";

    private static final String REWARDED_AD_UNIT_ID =
            "ca-app-pub-3536462435818120/4449567119";

    private WebView webView;
    private WebViewAssetLoader assetLoader;

    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;

    private boolean adsInitialized = false;
    private boolean interstitialLoading = false;
    private boolean rewardedLoading = false;
    private boolean adIsShowing = false;
    private boolean rewardRequestPending = false;
    private boolean rewardEarnedForCurrentAd = false;

    private final Handler mainHandler =
            new Handler(Looper.getMainLooper());

    private final Runnable rewardRequestTimeout = () -> {
        if (rewardRequestPending) {
            rewardRequestPending = false;

            Log.w(
                    TAG,
                    "Rewarded ad request timed out."
            );

            notifyRewardUnavailable();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().requestFeature(Window.FEATURE_NO_TITLE);

        getWindow().setSoftInputMode(
                WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        );

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFDCEAFE);

        setContentView(webView);

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler(
                        "/assets/",
                        new WebViewAssetLoader.AssetsPathHandler(this)
                )
                .build();

        WebSettings settings = webView.getSettings();

        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);

        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);

        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);

        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);

        settings.setMixedContentMode(
                WebSettings.MIXED_CONTENT_NEVER_ALLOW
        );

        settings.setMediaPlaybackRequiresUserGesture(true);

        webView.setWebViewClient(new WebViewClient() {

            @Override
            public WebResourceResponse shouldInterceptRequest(
                    WebView view,
                    WebResourceRequest request
            ) {
                return assetLoader.shouldInterceptRequest(
                        request.getUrl()
                );
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView view,
                    WebResourceRequest request
            ) {
                return !isTrustedAppUrl(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView view,
                    String url
            ) {
                return !isTrustedAppUrl(Uri.parse(url));
            }
        });

        webView.setWebChromeClient(new WebChromeClient());

        webView.addJavascriptInterface(
                new AdBridge(),
                "AndroidAds"
        );

        webView.loadUrl(
                "https://appassets.androidplatform.net/assets/www/index.html"
        );

        MobileAds.initialize(this, initializationStatus -> {

            if (isFinishing() || isDestroyed()) {
                return;
            }

            adsInitialized = true;

            Log.d(TAG, "AdMob initialization completed.");

            loadInterstitialAd();
            loadRewardedAd();
        });
    }

    private boolean isTrustedAppUrl(Uri uri) {
        return uri != null
                && "https".equalsIgnoreCase(uri.getScheme())
                && APP_ASSET_HOST.equalsIgnoreCase(uri.getHost());
    }

    // ==========================================
    // INTERSTITIAL ADS
    // ==========================================

    private void loadInterstitialAd() {

        if (!adsInitialized
                || isFinishing()
                || isDestroyed()
                || interstitialAd != null
                || interstitialLoading) {
            return;
        }

        interstitialLoading = true;

        Log.d(TAG, "Loading interstitial ad.");

        InterstitialAd.load(
                this,
                INTERSTITIAL_AD_UNIT_ID,
                new AdRequest.Builder().build(),

                new InterstitialAdLoadCallback() {

                    @Override
                    public void onAdLoaded(
                            @NonNull InterstitialAd ad
                    ) {

                        interstitialLoading = false;

                        if (isFinishing() || isDestroyed()) {
                            return;
                        }

                        interstitialAd = ad;

                        Log.d(TAG, "Interstitial ad loaded.");
                    }

                    @Override
                    public void onAdFailedToLoad(
                            @NonNull LoadAdError error
                    ) {

                        interstitialLoading = false;
                        interstitialAd = null;

                        Log.e(
                                TAG,
                                "Interstitial load failed. Code="
                                        + error.getCode()
                                        + ", domain="
                                        + error.getDomain()
                                        + ", message="
                                        + error.getMessage()
                        );
                    }
                }
        );
    }

    private void showInterstitialIfReady() {

        if (isFinishing() || isDestroyed() || adIsShowing) {
            return;
        }

        if (rewardRequestPending) {
            Log.d(
                    TAG,
                    "Interstitial skipped while rewarded ad is pending."
            );

            return;
        }

        if (interstitialAd == null) {

            Log.d(
                    TAG,
                    "Interstitial not ready. Request skipped."
            );

            loadInterstitialAd();

            return;
        }

        showLoadedInterstitial();
    }

    private void showLoadedInterstitial() {

        if (interstitialAd == null
                || adIsShowing
                || isFinishing()
                || isDestroyed()) {
            return;
        }

        InterstitialAd adToShow = interstitialAd;

        interstitialAd = null;
        adIsShowing = true;

        adToShow.setFullScreenContentCallback(
                new FullScreenContentCallback() {

                    @Override
                    public void onAdShowedFullScreenContent() {
                        Log.d(TAG, "Interstitial displayed.");
                    }

                    @Override
                    public void onAdDismissedFullScreenContent() {

                        Log.d(TAG, "Interstitial dismissed.");

                        adIsShowing = false;

                        loadInterstitialAd();
                    }

                    @Override
                    public void onAdFailedToShowFullScreenContent(
                            @NonNull AdError error
                    ) {

                        Log.e(
                                TAG,
                                "Interstitial display failed. Code="
                                        + error.getCode()
                                        + ", message="
                                        + error.getMessage()
                        );

                        adIsShowing = false;

                        loadInterstitialAd();
                    }
                }
        );

        try {

            adToShow.show(this);

        } catch (Exception error) {

            adIsShowing = false;

            Log.e(
                    TAG,
                    "Interstitial display exception.",
                    error
            );

            loadInterstitialAd();
        }
    }

    // ==========================================
    // REWARDED ADS
    // ==========================================

    private void loadRewardedAd() {

        if (!adsInitialized
                || isFinishing()
                || isDestroyed()
                || rewardedAd != null
                || rewardedLoading) {
            return;
        }

        rewardedLoading = true;

        Log.d(TAG, "Loading rewarded ad.");

        RewardedAd.load(
                this,
                REWARDED_AD_UNIT_ID,
                new AdRequest.Builder().build(),

                new RewardedAdLoadCallback() {

                    @Override
                    public void onAdLoaded(
                            @NonNull RewardedAd ad
                    ) {

                        rewardedLoading = false;

                        if (isFinishing() || isDestroyed()) {
                            return;
                        }

                        rewardedAd = ad;

                        Log.d(TAG, "Rewarded ad loaded.");

                        if (rewardRequestPending && !adIsShowing) {

                            rewardRequestPending = false;

                            mainHandler.removeCallbacks(
                                    rewardRequestTimeout
                            );

                            showLoadedRewardedAd();
                        }
                    }

                    @Override
                    public void onAdFailedToLoad(
                            @NonNull LoadAdError error
                    ) {

                        rewardedLoading = false;
                        rewardedAd = null;

                        Log.e(
                                TAG,
                                "Rewarded load failed. Code="
                                        + error.getCode()
                                        + ", domain="
                                        + error.getDomain()
                                        + ", message="
                                        + error.getMessage()
                        );

                        if (rewardRequestPending) {

                            rewardRequestPending = false;

                            mainHandler.removeCallbacks(
                                    rewardRequestTimeout
                            );

                            notifyRewardUnavailable();
                        }
                    }
                }
        );
    }

    private void showRewardedAd() {

        if (isFinishing() || isDestroyed()) {
            return;
        }

        if (adIsShowing) {

            Log.d(
                    TAG,
                    "Another advert is already showing."
            );

            notifyRewardUnavailable();

            return;
        }

        if (rewardedAd != null) {
            showLoadedRewardedAd();
            return;
        }

        if (rewardRequestPending) {

            Log.d(
                    TAG,
                    "Rewarded request is already pending."
            );

            return;
        }

        rewardRequestPending = true;

        mainHandler.removeCallbacks(rewardRequestTimeout);

        mainHandler.postDelayed(
                rewardRequestTimeout,
                REWARDED_LOAD_TIMEOUT_MS
        );

        if (!rewardedLoading) {
            loadRewardedAd();
        }
    }

    private void showLoadedRewardedAd() {

        if (rewardedAd == null
                || adIsShowing
                || isFinishing()
                || isDestroyed()) {
            return;
        }

        RewardedAd adToShow = rewardedAd;

        rewardedAd = null;
        adIsShowing = true;
        rewardEarnedForCurrentAd = false;

        adToShow.setFullScreenContentCallback(
                new FullScreenContentCallback() {

                    @Override
                    public void onAdShowedFullScreenContent() {
                        Log.d(TAG, "Rewarded ad displayed.");
                    }

                    @Override
                    public void onAdDismissedFullScreenContent() {

                        Log.d(TAG, "Rewarded ad dismissed.");

                        adIsShowing = false;
                        rewardEarnedForCurrentAd = false;

                        loadRewardedAd();
                    }

                    @Override
                    public void onAdFailedToShowFullScreenContent(
                            @NonNull AdError error
                    ) {

                        Log.e(
                                TAG,
                                "Rewarded display failed. Code="
                                        + error.getCode()
                                        + ", message="
                                        + error.getMessage()
                        );

                        boolean rewardWasEarned =
                                rewardEarnedForCurrentAd;

                        adIsShowing = false;
                        rewardEarnedForCurrentAd = false;

                        if (!rewardWasEarned) {
                            notifyRewardUnavailable();
                        }

                        loadRewardedAd();
                    }
                }
        );

        try {

            adToShow.show(this, rewardItem -> {

                if (rewardEarnedForCurrentAd) {
                    return;
                }

                rewardEarnedForCurrentAd = true;

                Log.d(
                        TAG,
                        "Reward earned. Amount="
                                + rewardItem.getAmount()
                                + ", type="
                                + rewardItem.getType()
                );

                runOnUiThread(() -> notifyRewardEarned());
            });

        } catch (Exception error) {

            adIsShowing = false;
            rewardEarnedForCurrentAd = false;

            Log.e(
                    TAG,
                    "Rewarded display exception.",
                    error
            );

            notifyRewardUnavailable();

            loadRewardedAd();
        }
    }

    private void notifyRewardEarned() {

        if (webView == null || isFinishing() || isDestroyed()) {
            return;
        }

        webView.evaluateJavascript(
                "window.dispatchEvent(new Event('wordPuzzleRewardEarned'));",
                null
        );
    }

    private void notifyRewardUnavailable() {

        if (webView == null || isFinishing() || isDestroyed()) {
            return;
        }

        webView.post(() -> {

            if (webView != null
                    && !isFinishing()
                    && !isDestroyed()) {

                webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('wordPuzzleRewardUnavailable'));",
                        null
                );
            }
        });
    }

    // ==========================================
    // JAVASCRIPT BRIDGE
    // ==========================================

    private final class AdBridge {

        @JavascriptInterface
        public void showInterstitial() {

            runOnUiThread(
                    () -> showInterstitialIfReady()
            );
        }

        @JavascriptInterface
        public void showRewarded() {

            runOnUiThread(
                    () -> showRewardedAd()
            );
        }
    }

    // ==========================================
    // BACK BUTTON AND CLEANUP
    // ==========================================

    @Override
    public void onBackPressed() {

        if (webView != null && webView.canGoBack()) {

            webView.goBack();

        } else {

            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {

        mainHandler.removeCallbacksAndMessages(null);

        interstitialAd = null;
        rewardedAd = null;
        rewardRequestPending = false;

        if (webView != null) {

            webView.removeJavascriptInterface("AndroidAds");

            webView.stopLoading();
            webView.destroy();

            webView = null;
        }

        super.onDestroy();
    }
}
