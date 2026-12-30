
package com.oyelami.wordpuzzle;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.Window;
import android.view.WindowManager;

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

    private static final String INTERSTITIAL_AD_UNIT_ID =
            "ca-app-pub-3536462435818120/9153081534";

    private static final String REWARDED_AD_UNIT_ID =
            "ca-app-pub-3536462435818120/4449567119";

    private static final long REWARDED_WAIT_TIME = 12000;

    private WebView webView;
    private WebViewAssetLoader assetLoader;

    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;

    private boolean adIsShowing = false;
    private boolean interstitialRequested = false;
    private boolean interstitialLoading = false;
    private boolean rewardedLoading = false;
    private boolean rewardedRequested = false;
    private boolean adsInitialized = false;

    private final Handler mainHandler =
            new Handler(Looper.getMainLooper());

    private final Runnable rewardedTimeout = () -> {
        if (rewardedRequested && rewardedAd == null) {
            rewardedRequested = false;

            Log.d(TAG, "Rewarded ad wait timed out.");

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

            Log.d(TAG, "AdMob initialized successfully.");

            loadInterstitialAd();
            loadRewardedAd();
        });
    }

    // ==========================================
    // INTERSTITIAL AD LOADING
    // ==========================================

    private void loadInterstitialAd() {
        if (!adsInitialized ||
                isFinishing() ||
                isDestroyed() ||
                interstitialAd != null ||
                interstitialLoading) {
            return;
        }

        interstitialLoading = true;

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

                        if (interstitialRequested && !adIsShowing) {
                            showLoadedInterstitial();
                        }
                    }

                    @Override
                    public void onAdFailedToLoad(
                            @NonNull LoadAdError error
                    ) {
                        interstitialLoading = false;
                        interstitialAd = null;
                        interstitialRequested = false;

                        Log.e(
                                TAG,
                                "Interstitial load failed: "
                                        + error.getMessage()
                        );

                        notifyInterstitialUnavailable();
                    }
                }
        );
    }

    private void showInterstitialIfReady() {
        if (isFinishing() || isDestroyed() || adIsShowing) {
            return;
        }

        if (interstitialAd == null) {
            interstitialRequested = true;
            loadInterstitialAd();
            return;
        }

        showLoadedInterstitial();
    }

    private void showLoadedInterstitial() {
        if (interstitialAd == null ||
                adIsShowing ||
                isFinishing() ||
                isDestroyed()) {
            return;
        }

        InterstitialAd adToShow = interstitialAd;

        interstitialAd = null;
        interstitialRequested = false;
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
                                "Interstitial display failed: "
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

            Log.e(TAG, "Interstitial exception.", error);

            loadInterstitialAd();
        }
    }

    private void notifyInterstitialUnavailable() {
        if (webView == null ||
                isFinishing() ||
                isDestroyed()) {
            return;
        }

        webView.post(() -> {
            if (webView != null &&
                    !isFinishing() &&
                    !isDestroyed()) {
                webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('wordPuzzleInterstitialUnavailable'));",
                        null
                );
            }
        });
    }

    // ==========================================
    // REWARDED AD LOADING
    // ==========================================

    private void loadRewardedAd() {
        if (!adsInitialized ||
                isFinishing() ||
                isDestroyed() ||
                rewardedAd != null ||
                rewardedLoading) {
            return;
        }

        rewardedLoading = true;

        Log.d(TAG, "Loading rewarded ad...");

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

                        if (rewardedRequested && !adIsShowing) {
                            mainHandler.removeCallbacks(
                                    rewardedTimeout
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
                                "Rewarded load failed: "
                                        + error.getMessage()
                        );

                        if (rewardedRequested) {
                            rewardedRequested = false;

                            mainHandler.removeCallbacks(
                                    rewardedTimeout
                            );

                            notifyRewardUnavailable();
                        }
                    }
                }
        );
    }

    // ==========================================
    // REQUEST REWARDED AD
    // ==========================================

    private void showRewardedAd() {
        if (isFinishing() ||
                isDestroyed() ||
                adIsShowing) {
            return;
        }

        if (rewardedRequested) {
            Log.d(TAG, "A rewarded ad request is already pending.");
            return;
        }

        if (rewardedAd == null) {
            rewardedRequested = true;

            mainHandler.removeCallbacks(rewardedTimeout);

            mainHandler.postDelayed(
                    rewardedTimeout,
                    REWARDED_WAIT_TIME
            );

            Log.d(TAG, "Waiting for rewarded ad to load.");

            loadRewardedAd();

            return;
        }

        showLoadedRewardedAd();
    }

    // ==========================================
    // DISPLAY REWARDED AD
    // ==========================================

    private void showLoadedRewardedAd() {
        if (rewardedAd == null ||
                adIsShowing ||
                isFinishing() ||
                isDestroyed()) {
            return;
        }

        mainHandler.removeCallbacks(rewardedTimeout);
        rewardedRequested = false;

        RewardedAd adToShow = rewardedAd;

        rewardedAd = null;
        adIsShowing = true;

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
                        loadRewardedAd();
                    }

                    @Override
                    public void onAdFailedToShowFullScreenContent(
                            @NonNull AdError error
                    ) {
                        Log.e(
                                TAG,
                                "Rewarded display failed: "
                                        + error.getMessage()
                        );

                        adIsShowing = false;
                        loadRewardedAd();
                    }
                }
        );

        try {
            adToShow.show(this, rewardItem -> {
                Log.d(
                        TAG,
                        "Reward earned: " + rewardItem.getAmount()
                );

                runOnUiThread(() -> {
                    if (webView != null &&
                            !isFinishing() &&
                            !isDestroyed()) {
                        webView.evaluateJavascript(
                                "window.dispatchEvent(new Event('wordPuzzleRewardEarned'));",
                                null
                        );
                    }
                });
            });

        } catch (Exception error) {
            adIsShowing = false;

            Log.e(TAG, "Rewarded ad exception.", error);

            loadRewardedAd();
        }
    }

    private void notifyRewardUnavailable() {
        if (webView == null ||
                isFinishing() ||
                isDestroyed()) {
            return;
        }

        webView.post(() -> {
            if (webView != null &&
                    !isFinishing() &&
                    !isDestroyed()) {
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

    private class AdBridge {

        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> showInterstitialIfReady());
        }

        @JavascriptInterface
        public void showRewarded() {
            runOnUiThread(() -> showRewardedAd());
        }
    }

    // ==========================================
    // BACK BUTTON
    // ==========================================

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    // ==========================================
    // CLEANUP
    // ==========================================

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);

        interstitialAd = null;
        rewardedAd = null;

        if (webView != null) {
            webView.removeJavascriptInterface("AndroidAds");
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }

        super.onDestroy();
    }
}
