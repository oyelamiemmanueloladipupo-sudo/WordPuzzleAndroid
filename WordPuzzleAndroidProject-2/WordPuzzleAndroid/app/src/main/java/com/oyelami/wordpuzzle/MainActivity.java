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

public class MainActivity extends Activity {

    private static final String TAG = "WordPuzzleAds";
    // Google's official test interstitial ID. Keep this during development.
    private static final String INTERSTITIAL_TEST_AD_UNIT_ID =
        "ca-app-pub-3940256099942544/1033173712";

    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private InterstitialAd interstitialAd;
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

        // Initialize the SDK and preload a test ad while the player is playing.
        MobileAds.initialize(this, initializationStatus -> loadInterstitialAd());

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
                    Log.w(TAG, "Interstitial failed to load: " + error.getMessage());
                }
            }
        );
    }

    private void showInterstitialIfReady() {
        if (isFinishing() || isDestroyed() || adIsShowing) return;

        if (interstitialAd == null) {
            // The game-over screen remains usable when no ad is ready.
            loadInterstitialAd();
            return;
        }

        InterstitialAd adToShow = interstitialAd;
        interstitialAd = null;

        adToShow.setFullScreenContentCallback(new FullScreenContentCallback() {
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
            public void onAdFailedToShowFullScreenContent(@NonNull AdError error) {
                adIsShowing = false;
                Log.w(TAG, "Interstitial failed to show: " + error.getMessage());
                loadInterstitialAd();
            }
        });

        adToShow.show(this);
    }

    private class AdBridge {
        @JavascriptInterface
        public void showInterstitial() {
            runOnUiThread(() -> showInterstitialIfReady());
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
        if (webView != null) {
            webView.removeJavascriptInterface("AndroidAds");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
