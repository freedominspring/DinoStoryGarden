package com.dinostorygarden.tapping;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.input.InputManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.DisplayCutout;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.webkit.WebViewAssetLoader;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

/** Offline, permission-free Android host for the Garden and Picnic modes. */
public final class MainActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/assets/game/index.html?android=1";
    private final Handler handler = new Handler(Looper.getMainLooper());
    private WebView web;
    private GardenGamepads pads;
    private boolean foreground;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_NEVER;
        }
        web = new WebView(this);
        pads = new GardenGamepads(web, getSystemService(InputManager.class), handler);
        web.setBackgroundColor(Color.rgb(237, 241, 215));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(true);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        // Gamepad input arrives through evaluateJavascript, which is not a
        // DOM gesture. DinoSound still waits for a deliberate player action.
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        // Disable zoom recognition without intercepting MotionEvents; every new
        // finger must still reach the game's pointerdown handler.
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        CookieManager.getInstance().setAcceptCookie(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        WebView.setWebContentsDebuggingEnabled(false);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse local = loader.shouldInterceptRequest(request.getUrl());
                if (local != null) return local;
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream("Offline asset unavailable".getBytes(StandardCharsets.UTF_8)));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isPackagedUrl(request.getUrl());
            }
            @Override public void onPageFinished(WebView view, String url) {
                immersive();
                if (!foreground) pauseGameAndEngine();
                else wakeGame();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) { request.deny(); }
        });
        // Android 15 may draw landscape content beneath a camera cutout even when
        // a window requests NEVER. Size the actual WebView inside safe margins,
        // so CSS viewport measurements and the canvas use the same usable area.
        FrameLayout safeRoot = new FrameLayout(this);
        safeRoot.setBackgroundColor(Color.rgb(237, 241, 215));
        safeRoot.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        safeRoot.setOnApplyWindowInsetsListener((view, insets) -> {
            int left = 0, top = 0, right = 0, bottom = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets safe = insets.getInsets(WindowInsets.Type.displayCutout());
                left = safe.left; top = safe.top; right = safe.right; bottom = safe.bottom;
            } else if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout safe = insets.getDisplayCutout();
                if (safe != null) {
                    left = safe.getSafeInsetLeft(); top = safe.getSafeInsetTop();
                    right = safe.getSafeInsetRight(); bottom = safe.getSafeInsetBottom();
                }
            }
            FrameLayout.LayoutParams layout = (FrameLayout.LayoutParams) web.getLayoutParams();
            if (layout.leftMargin != left || layout.topMargin != top
                    || layout.rightMargin != right || layout.bottomMargin != bottom) {
                layout.setMargins(left, top, right, bottom);
                web.setLayoutParams(layout);
            }
            return insets;
        });
        setContentView(safeRoot);
        safeRoot.requestApplyInsets();
        web.loadUrl(HOME);
        immersive();
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        return (pads != null && pads.key(event)) || super.dispatchKeyEvent(event);
    }

    @Override public boolean dispatchGenericMotionEvent(MotionEvent event) {
        return (pads != null && pads.motion(event)) || super.dispatchGenericMotionEvent(event);
    }

    private boolean isPackagedUrl(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost())
                && uri.getPath() != null && uri.getPath().startsWith("/assets/game/");
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
        if (web != null) { web.onResume(); web.resumeTimers(); }
        wakeGame();
        immersive();
    }

    @Override protected void onPause() {
        foreground = false;
        if (pads != null) pads.suspend();
        pauseGameAndEngine();
        super.onPause();
    }

    private void pauseGameAndEngine() {
        if (web == null) return;
        web.evaluateJavascript("(()=>{if(window.DINO_ANDROID){window.DINO_ANDROID.pause();}else{window.dispatchEvent(new Event('blur'));}return true;})()",
                ignored -> suspendEngineWhenBackgrounded());
        // Keep a bounded native fallback if the renderer is already suspended.
        handler.postDelayed(this::suspendEngineWhenBackgrounded, 120);
    }

    private void suspendEngineWhenBackgrounded() {
        if (!foreground && web != null) { web.onPause(); web.pauseTimers(); }
    }

    private void wakeGame() {
        // Re-send the snapshot after navigation, reconnect and lifecycle wake.
        if (foreground && pads != null) pads.resume();
        if (web != null) web.evaluateJavascript(
                "(()=>{if(window.DINO_ANDROID&&window.DINO_ANDROID.wake){window.DINO_ANDROID.wake();}return true;})()", null);
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (web != null) web.evaluateJavascript(
                "(()=>{if(window.DINO_ANDROID){window.DINO_ANDROID.back();}else{document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}));}return true;})()", null);
    }

    @SuppressWarnings("deprecation")
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus && pads != null) pads.suspend();
        if (hasFocus) {
            // Focus can return after Activity.onResume while a renderer was
            // still suspended. Wake its timers once it is visibly foreground.
            if (foreground && web != null) { web.onResume(); web.resumeTimers(); wakeGame(); }
            immersive();
        }
    }

    @Override protected void onDestroy() {
        if (pads != null) { pads.destroy(); pads = null; }
        handler.removeCallbacksAndMessages(null);
        if (web != null) { web.stopLoading(); web.destroy(); web = null; }
        super.onDestroy();
    }
}
