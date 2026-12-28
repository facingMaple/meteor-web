package cn.linfengya.meteorweb;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.graphics.drawable.RippleDrawable;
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
import android.webkit.PermissionRequest;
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
    private static final int REQUEST_VOICE = 1;
    private FrameLayout root;
    private WebView webView;
    private ProgressBar progress;
    private LinearLayout errorPanel;
    private TextView errorText;
    private String bootstrap;
    private boolean mainFrameFailed;
    private boolean resumed, microphoneDialog;
    private PermissionRequest pendingMicrophone;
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

    private boolean isGameMicrophone(PermissionRequest request) {
        if (!resumed || mainFrameFailed || webView == null || isFinishing() || isDestroyed()) return false;
        String current = webView.getUrl();
        if (!isGameUrl(current)) return false;
        Uri page = Uri.parse(current), origin = request.getOrigin();
        String[] resources = request.getResources();
        return resources.length == 1 && PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])
            && origin != null && "https".equalsIgnoreCase(origin.getScheme())
            && page.getHost().equalsIgnoreCase(origin.getHost())
            && page.getUserInfo() == null && origin.getUserInfo() == null
            && (origin.getPort() == -1 || origin.getPort() == 443);
    }

    private void finishMicrophone(boolean allow) {
        PermissionRequest request = pendingMicrophone;
        pendingMicrophone = null;
        if (request == null) return;
        if (allow && isGameMicrophone(request)
                && checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            request.grant(new String[] { PermissionRequest.RESOURCE_AUDIO_CAPTURE });
        } else request.deny();
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != REQUEST_VOICE || !microphoneDialog) return;
        microphoneDialog = false;
        boolean granted = permissions.length == 1 && Manifest.permission.RECORD_AUDIO.equals(permissions[0])
            && results.length == 1 && results[0] == PackageManager.PERMISSION_GRANTED;
        // The system dialog can pause the activity until after it returns the result.
        if (!granted || resumed) finishMicrophone(granted);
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
                finishMicrophone(false);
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
                if (webView == view) pendingMicrophone = null;
                root.removeView(view);
                view.destroy();
                if (webView == view) webView = null;
                showError("游戏画面已停止，点击重新连接继续。");
                return true;
            }
        });
        final WebView owner = webView;
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest request) {
                if (owner != webView || microphoneDialog || pendingMicrophone != null || !isGameMicrophone(request)) {
                    request.deny();
                    return;
                }
                pendingMicrophone = request;
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    finishMicrophone(true);
                } else {
                    microphoneDialog = true;
                    requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, REQUEST_VOICE);
                }
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pendingMicrophone == request) pendingMicrophone = null;
            }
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
        finishMicrophone(false);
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
        if (webView == null || mainFrameFailed) { confirmExit(false); return; }
        if (!isGameUrl(webView.getUrl())) { if (webView.canGoBack()) webView.goBack(); else confirmExit(false); return; }
        webView.evaluateJavascript("(function(){"
            + "const action=window.__meteorAndroid?window.__meteorAndroid.handleBack():'history';"
            + "const page=document.documentElement;"
            + "return action!=='handled' && page && page.lang==='en'?'en-'+action:action;})()", result -> {
            if ("\"handled\"".equals(result)) return;
            boolean history = "\"history\"".equals(result) || "\"en-history\"".equals(result);
            if (history && webView != null && webView.canGoBack()) webView.goBack();
            else confirmExit("\"en-exit\"".equals(result) || "\"en-history\"".equals(result));
        });
    }

    private void confirmExit(boolean english) {
        TextView title = new TextView(this);
        title.setText(english ? "Exit game?" : "退出游戏？");
        title.setTextColor(INK);
        title.setTextSize(22);
        title.setTypeface(Typeface.SERIF, Typeface.BOLD);
        title.setPadding(dp(24), dp(20), dp(24), dp(8));
        AlertDialog dialog = new AlertDialog.Builder(this, android.R.style.Theme_Material_Light_Dialog_Alert)
            .setCustomTitle(title)
            .setMessage(english ? "Your progress in this match may be lost." : "当前对局进度可能不会保留。")
            .setNegativeButton(english ? "Resume" : "继续游戏", (d, which) -> immersive())
            .setPositiveButton(english ? "Exit" : "退出", (d, which) -> finish()).create();
        GradientDrawable paper = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
            new int[] {0xffedeae4, 0xffe2dfd7, 0xffdcd9d1});
        paper.setStroke(dp(1), 0xff796951);
        dialog.getWindow().setBackgroundDrawable(new InsetDrawable(paper, dp(12)));
        dialog.setOnDismissListener(d -> immersive());
        dialog.show();
        TextView message = dialog.findViewById(android.R.id.message);
        if (message != null) message.setTextColor(0xff48443f);
        styleExitButton(dialog.getButton(AlertDialog.BUTTON_NEGATIVE), true);
        styleExitButton(dialog.getButton(AlertDialog.BUTTON_POSITIVE), false);
    }

    private void styleExitButton(Button button, boolean primary) {
        GradientDrawable surface = new GradientDrawable();
        surface.setColor(primary ? 0xff282725 : 0xffedeae4);
        surface.setStroke(dp(1), primary ? INK : 0xff796951);
        button.setBackgroundTintList(null);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(primary ? 0x40ffffff : 0x30000000),
            new InsetDrawable(surface, dp(4)), null));
        button.setAllCaps(false);
        button.setTextColor(primary ? 0xfffbf9f3 : INK);
        button.setPadding(dp(18), dp(6), dp(18), dp(6));
        button.setMinHeight(dp(48));
    }

    @SuppressWarnings("deprecation") @Override public void onBackPressed() { handleBack(); }
    @Override public void onWindowFocusChanged(boolean focused) { super.onWindowFocusChanged(focused); if (focused) immersive(); }
    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (webView != null) { webView.resumeTimers(); webView.onResume(); }
        if (!microphoneDialog) finishMicrophone(true);
        immersive();
    }
    @Override protected void onPause() {
        resumed = false;
        if (webView != null) {
            if (isGameUrl(webView.getUrl())) webView.evaluateJavascript("window.dispatchEvent(new Event('blur'));", null);
            webView.onPause(); webView.pauseTimers();
        }
        super.onPause();
    }
    @Override protected void onStop() {
        finishMicrophone(false);
        super.onStop();
    }
    @Override protected void onSaveInstanceState(Bundle state) { if (webView != null) webView.saveState(state); super.onSaveInstanceState(state); }
    @Override protected void onDestroy() {
        finishMicrophone(false);
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(backCallback);
        if (webView != null) { root.removeView(webView); webView.destroy(); webView = null; }
        super.onDestroy();
    }
}
