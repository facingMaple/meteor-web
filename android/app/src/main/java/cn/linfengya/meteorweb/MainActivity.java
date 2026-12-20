package cn.linfengya.meteorweb;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final int INK = Color.rgb(24, 25, 24);
    private FrameLayout root;
    private WebView webView;
    private ProgressBar progress;
    private LinearLayout errorPanel;
    private TextView errorText;
    private String bootstrap;
    private boolean mainFrameFailed;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;
    private OnBackInvokedCallback backCallback;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams attributes = getWindow().getAttributes();
            attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(attributes);
        }
        root = new FrameLayout(this);
        root.setBackgroundColor(INK);
        setContentView(root);
        bootstrap = readBootstrap();
        createWebView();
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new FrameLayout.LayoutParams(-1, dp(3), Gravity.TOP));
        createErrorPanel();
        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = this::handleBack;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, backCallback);
        }
        immersive();
        if (state == null || webView.restoreState(state) == null) loadGame();
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }

    private boolean isGameUrl(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        String host = uri.getHost(), path = uri.getPath();
        return "https".equalsIgnoreCase(uri.getScheme())
            && ("linfengya.cn".equalsIgnoreCase(host) || "www.linfengya.cn".equalsIgnoreCase(host))
            && (uri.getPort() == -1 || uri.getPort() == 443)
            && path != null && (path.equals("/lx") || path.startsWith("/lx/"));
    }

    private void createWebView() {
        webView = new WebView(this) {
            @Override public boolean onGenericMotionEvent(MotionEvent event) {
                if (event.getAction() == MotionEvent.ACTION_SCROLL
                    && (event.getMetaState() & (KeyEvent.META_CTRL_ON | KeyEvent.META_META_ON)) != 0) return true;
                return super.onGenericMotionEvent(event);
            }
        };
        webView.setBackgroundColor(INK);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setVerticalScrollBarEnabled(false);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " MeteorWebAndroid/0.1.0");
        webView.setOnKeyListener((view, code, event) -> (event.isCtrlPressed() || event.isMetaPressed())
            && (code == KeyEvent.KEYCODE_PLUS || code == KeyEvent.KEYCODE_EQUALS || code == KeyEvent.KEYCODE_MINUS
                || code == KeyEvent.KEYCODE_0 || code == KeyEvent.KEYCODE_NUMPAD_ADD || code == KeyEvent.KEYCODE_NUMPAD_SUBTRACT));
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                String url = request.getUrl().toString();
                if (isGameUrl(url)) return false;
                String scheme = request.getUrl().getScheme();
                if (request.hasGesture() && ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (RuntimeException ignored) { }
                }
                return true;
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                mainFrameFailed = false;
                if (progress != null) { progress.setProgress(0); progress.setVisibility(View.VISIBLE); }
                if (errorPanel != null) errorPanel.setVisibility(View.GONE);
            }
            @Override public void onPageCommitVisible(WebView view, String url) { injectBootstrap(view, url); }
            @Override public void onPageFinished(WebView view, String url) {
                injectBootstrap(view, url);
                if (!mainFrameFailed) progress.setVisibility(View.GONE);
                immersive();
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showError("暂时无法连接游戏服务器，请检查网络后重试。");
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
                if (request.isForMainFrame()) showError("游戏服务器暂时不可用，请稍后重试。");
            }
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                if (isGameUrl(error.getUrl())) showError("安全连接未能建立，请检查手机时间和网络后重试。");
            }
            @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                root.removeView(view);
                view.destroy();
                if (webView == view) webView = null;
                showError("游戏画面已停止，点击重新连接继续。");
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) { if (progress != null) progress.setProgress(value); }
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) { callback.onCustomViewHidden(); return; }
                customView = view;
                customViewCallback = callback;
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                immersive();
            }
            @Override public void onHideCustomView() { hideCustomView(); }
        });
        root.addView(webView, 0, new FrameLayout.LayoutParams(-1, -1));
    }

    private void injectBootstrap(WebView view, String url) {
        if (isGameUrl(url)) view.evaluateJavascript(bootstrap, null);
    }

    private String readBootstrap() {
        try (InputStream input = getAssets().open("webview-bootstrap.js"); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            return new String(output.toByteArray(), StandardCharsets.UTF_8);
        } catch (java.io.IOException error) { throw new IllegalStateException("Missing packaged viewport configuration", error); }
    }

    private void createErrorPanel() {
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setPadding(dp(32), dp(16), dp(32), dp(16));
        errorPanel.setBackgroundColor(INK);
        errorText = new TextView(this);
        errorText.setTextColor(Color.rgb(231, 222, 201));
        errorText.setTextSize(17);
        errorText.setGravity(Gravity.CENTER);
        errorPanel.addView(errorText);
        Button retry = new Button(this);
        retry.setText("重新连接");
        retry.setOnClickListener(view -> loadGame());
        LinearLayout.LayoutParams buttonLayout = new LinearLayout.LayoutParams(-2, -2);
        buttonLayout.topMargin = dp(20);
        errorPanel.addView(retry, buttonLayout);
        root.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
        errorPanel.setVisibility(View.GONE);
    }

    private void showError(String message) {
        mainFrameFailed = true;
        progress.setVisibility(View.GONE);
        errorText.setText(message);
        errorPanel.setVisibility(View.VISIBLE);
    }

    private void loadGame() {
        if (webView == null) createWebView();
        errorPanel.setVisibility(View.GONE);
        mainFrameFailed = false;
        webView.loadUrl(getString(R.string.game_url));
    }

    @SuppressWarnings("deprecation") private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                controller.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    private void hideCustomView() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        if (customViewCallback != null) customViewCallback.onCustomViewHidden();
        customViewCallback = null;
        immersive();
    }

    private void handleBack() {
        if (customView != null) { hideCustomView(); return; }
        if (webView == null || mainFrameFailed) { confirmExit(); return; }
        if (!isGameUrl(webView.getUrl())) { if (webView.canGoBack()) webView.goBack(); else confirmExit(); return; }
        webView.evaluateJavascript("(function(){return window.__meteorAndroid?window.__meteorAndroid.handleBack():'history';})()", result -> {
            if ("\"handled\"".equals(result)) return;
            if ("\"history\"".equals(result) && webView != null && webView.canGoBack()) webView.goBack();
            else confirmExit();
        });
    }

    private void confirmExit() {
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("退出游戏？")
            .setMessage("当前对局进度可能不会保留。")
            .setNegativeButton("继续游戏", (d, which) -> immersive())
            .setPositiveButton("退出", (d, which) -> finish()).create();
        dialog.setOnDismissListener(d -> immersive());
        dialog.show();
    }

    @SuppressWarnings("deprecation") @Override public void onBackPressed() { handleBack(); }
    @Override public void onWindowFocusChanged(boolean focused) { super.onWindowFocusChanged(focused); if (focused) immersive(); }
    @Override protected void onResume() { super.onResume(); if (webView != null) { webView.resumeTimers(); webView.onResume(); } immersive(); }
    @Override protected void onPause() {
        if (webView != null) {
            if (isGameUrl(webView.getUrl())) webView.evaluateJavascript("window.dispatchEvent(new Event('blur'));", null);
            webView.onPause(); webView.pauseTimers();
        }
        super.onPause();
    }
    @Override protected void onSaveInstanceState(Bundle state) { if (webView != null) webView.saveState(state); super.onSaveInstanceState(state); }
    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        if (webView != null) { root.removeView(webView); webView.destroy(); webView = null; }
        super.onDestroy();
    }
}
