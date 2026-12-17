
package com.oyelami.wordpuzzle;

import android.app.Activity;
import android.os.Bundle;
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
import com.google.android.gms.ads.rewarded.RewardItem;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

public class MainActivity extends Activity {

    private static final String TAG = "WordPuzzleAds";

    // Official Google test ad IDs. Do not use your own live ads for testing.
    private static final String INTERSTITIAL_TEST_AD_UNIT_ID =
        "ca-app-pub-3940256099942544/1033173712";

    private static final String REWARDED_TEST_AD_UNIT_ID =
        "ca-app-pub-3940256099942544/5224354917";

    private WebView webView;
    private WebViewAssetLoader assetLoader;

    private InterstitialAd interstitialAd;
    private RewardedAd rewardedAd;

    private boolean adIsShowing = false;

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
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }
        });

        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new AdBridge(), "AndroidAds");

        MobileAds.initialize(this, initializationStatus -> {
            loadInterstitialAd();
            loadRewardedAd();
        });

        webView.loadUrl(
            "https://appassets.androidplatform.net/assets/www/index.html"
        );
    }

    private void loadInterstitialAd() {
        if (isFinishing() || isDestroyed() || interstitialAd != null) return;

        InterstitialAd.load(
            this,
            INTERSTITIAL_TEST_AD_UNIT_ID,
            new AdRequest.Builder().build(),
            new InterstitialAdLoadCallback() {
                @Override
                public void onAdLoaded(@NonNull InterstitialAd ad) {
                    if (isFinishing() || isDestroyed()) return;
                    interstitialAd = ad;
                    Log.d(TAG, "Test interstitial loaded.");
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError error) {
                    interstitialAd = null;
                    Log.w(TAG, "Interstitial failed: " + error.getMessage());
                }
            }
        );
    }

    private void loadRewardedAd() {
        if (isFinishing() || isDestroyed() || rewardedAd != null) return;

        RewardedAd.load(
            this,
            REWARDED_TEST_AD_UNIT_ID,
            new AdRequest.Builder().build(),
            new RewardedAdLoadCallback() {
                @Override
                public void onAdLoaded(@NonNull RewardedAd ad) {
                    if (isFinishing() || isDestroyed()) return;
                    rewardedAd = ad;
                    Log.d(TAG, "Test rewarded ad loaded.");
                }

                @Override
                public void onAdFailedToLoad(@NonNull LoadAdError error) {
                    rewardedAd = null;
                    Log.w(TAG, "Rewarded ad failed: " + error.getMessage());
                }
            }
        );
    }

    private void showInterstitialIfReady() {
        if (isFinishing() || isDestroyed() || adIsShowing) return;

        if (interstitialAd == null) {
            loadInterstitialAd();
            return;
        }

        InterstitialAd adToShow = interstitialAd;
        interstitialAd = null;

        adToShow.setFullScreenContentCallback(
            new FullScreenContentCallback() {
                @Override
                public void onAdShowedFullScreenContent() {
                    adIsShowing = true;
                }

                @Override
                public void onAdDismissedFullScreenContent() {
                    adIsShowing = false;
                    loadInterstitialAd();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(
                    @NonNull AdError error
                ) {
                    adIsShowing = false;
                    Log.w(TAG, "Interstitial show failed: " + error.getMessage());
                    loadInterstitialAd();
                }
            }
        );

        adToShow.show(this);
    }

    private void showRewardedAd() {
        if (isFinishing() || isDestroyed() || adIsShowing) return;

        if (rewardedAd == null) {
            loadRewardedAd();
            notifyRewardUnavailable();
            return;
        }

        RewardedAd adToShow = rewardedAd;
        rewardedAd = null;

        adToShow.setFullScreenContentCallback(
            new FullScreenContentCallback() {
                @Override
                public void onAdShowedFullScreenContent() {
                    adIsShowing = true;
                }

                @Override
                public void onAdDismissedFullScreenContent() {
                    adIsShowing = false;
                    loadRewardedAd();
                }

                @Override
                public void onAdFailedToShowFullScreenContent(
                    @NonNull AdError error
                ) {
                    adIsShowing = false;
                    Log.w(TAG, "Rewarded show failed: " + error.getMessage());
                    loadRewardedAd();
                }
            }
        );

        adToShow.show(this, rewardItem -> {
            // Notify the game ONLY after Google confirms the earned reward.
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new Event('wordPuzzleRewardEarned'));",
                        null
                    );
                }
            });
        });
    }

    private void notifyRewardUnavailable() {
        if (webView != null) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new Event('wordPuzzleRewardUnavailable'));",
                null
            );
        }
    }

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
        interstitialAd = null;
        rewardedAd = null;

        if (webView != null) {
            webView.removeJavascriptInterface("AndroidAds");
            webView.destroy();
            webView = null;
        }

        super.onDestroy();
    }
}
