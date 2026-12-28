package cn.linfengya.meteorweb.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.PermissionRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;
import org.json.JSONTokener;

public final class SmokeInstrumentation extends Instrumentation {
    private Activity activity;
    private WebView webView;
    private boolean playGame;
    private final JSONArray checks = new JSONArray();

    @Override public void onCreate(Bundle arguments) { super.onCreate(arguments); playGame = arguments != null && "true".equals(arguments.getString("play")); start(); }
    private void check(boolean condition, String name) {
        if (!condition) throw new AssertionError(name);
        checks.put(name);
    }
    private void expectMediaDenied(String origin, String... resources) {
        boolean[] denied = { false };
        webView.getWebChromeClient().onPermissionRequest(new PermissionRequest() {
            @Override public Uri getOrigin() { return Uri.parse(origin); }
            @Override public String[] getResources() { return resources; }
            @Override public void grant(String[] allowed) { throw new AssertionError("Unexpected media grant for " + origin); }
            @Override public void deny() { denied[0] = true; }
        });
        check(denied[0], "Denied " + java.util.Arrays.toString(resources) + " from " + origin);
    }
    private WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView)view;
        if (view instanceof ViewGroup) for (int i = 0; i < ((ViewGroup)view).getChildCount(); i++) {
            WebView result = findWebView(((ViewGroup)view).getChildAt(i));
            if (result != null) return result;
        }
        return null;
    }
    private Button findRetry(View view) {
        if (view instanceof Button && "重新连接".contentEquals(((Button)view).getText())) return (Button)view;
        if (view instanceof ViewGroup) for (int i = 0; i < ((ViewGroup)view).getChildCount(); i++) {
            Button result = findRetry(((ViewGroup)view).getChildAt(i));
            if (result != null) return result;
        }
        return null;
    }
    private Object evaluate(String expression) throws Exception {
        CountDownLatch latch = new CountDownLatch(1);
        String[] raw = new String[1];
        runOnMainSync(() -> webView.evaluateJavascript(expression, result -> { raw[0] = result; latch.countDown(); }));
        if (!latch.await(15, TimeUnit.SECONDS)) throw new AssertionError("WebView JavaScript callback timed out");
        return new JSONTokener(raw[0]).nextValue();
    }
    private void waitForPage() throws Exception {
        long end = SystemClock.uptimeMillis() + 90000;
        while (SystemClock.uptimeMillis() < end) {
            if (Boolean.TRUE.equals(evaluate("!!(window.__meteorAndroid && document.querySelector('#lobby'))"))) return;
            SystemClock.sleep(500);
        }
        throw new AssertionError("Online game did not reach its lobby: " + evaluate("document.body.innerText.slice(0,300)"));
    }
    private void pointer(long down, int action, float[][] positions) {
        MotionEvent.PointerProperties[] properties = new MotionEvent.PointerProperties[positions.length];
        MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[positions.length];
        for (int i = 0; i < positions.length; i++) {
            properties[i] = new MotionEvent.PointerProperties(); properties[i].id = i;
            properties[i].toolType = MotionEvent.TOOL_TYPE_FINGER;
            coords[i] = new MotionEvent.PointerCoords(); coords[i].x = positions[i][0]; coords[i].y = positions[i][1];
            coords[i].pressure = 1; coords[i].size = .1f;
        }
        MotionEvent event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, positions.length,
            properties, coords, 0, 0, 1, 1, 0, 0, InputDevice.SOURCE_TOUCHSCREEN, 0);
        sendPointerSync(event); event.recycle(); SystemClock.sleep(30);
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Intent launch = new Intent(Intent.ACTION_MAIN).setClassName("cn.linfengya.meteorweb", "cn.linfengya.meteorweb.MainActivity");
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity = startActivitySync(launch);
            waitForIdleSync(); SystemClock.sleep(2500);
            runOnMainSync(() -> {
                webView = findWebView(activity.getWindow().getDecorView());
                check(webView != null, "native WebView created");
                check(activity.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE, "landscape orientation");
                check(webView.getWidth() > webView.getHeight(), "landscape content dimensions");
                WebSettings settings = webView.getSettings();
                check(!settings.supportZoom() && !settings.getBuiltInZoomControls() && !settings.getDisplayZoomControls(), "native page zoom disabled");
                check(settings.getTextZoom() == 100, "text scale fixed at 100 percent");
                check(settings.getJavaScriptEnabled() && settings.getDomStorageEnabled(), "game scripting and persistent storage enabled");
                check(!settings.getAllowFileAccess() && !settings.getAllowContentAccess(), "local file access disabled");
                WindowInsets insets = activity.getWindow().getDecorView().getRootWindowInsets();
                check(insets != null && !insets.isVisible(WindowInsets.Type.statusBars()) && !insets.isVisible(WindowInsets.Type.navigationBars()), "immersive system bars hidden");
                check(webView.getUrl().startsWith("https://linfengya.cn/lx/"), "correct online game URL");
            });
            waitForPage();
            runOnMainSync(() -> {
                String audio = PermissionRequest.RESOURCE_AUDIO_CAPTURE, video = PermissionRequest.RESOURCE_VIDEO_CAPTURE;
                expectMediaDenied("http://linfengya.cn", audio);
                expectMediaDenied("https://linfengya.cn:8443", audio);
                expectMediaDenied("https://linfengya.cn.example.org", audio);
                expectMediaDenied("https://www.linfengya.cn", audio);
                expectMediaDenied("https://linfengya.cn", video);
                expectMediaDenied("https://linfengya.cn", audio, video);
                String gameTitle = "流星续剑录·江湖遗梦 2027";
                check(gameTitle.contentEquals(activity.getApplicationInfo().loadLabel(activity.getPackageManager()))
                    && gameTitle.contentEquals(activity.getTitle()), "launcher and activity keep the game title after page load");
            });
            check(Boolean.TRUE.equals(evaluate("(function(){const gl=document.createElement('canvas').getContext('webgl2');if(!gl)return false;const ext=gl.getExtension('WEBGL_lose_context');if(ext)ext.loseContext();return true;})()")), "WebGL 2 rendering is available");
            JSONObject viewport = new JSONObject((String)evaluate("JSON.stringify({scale:visualViewport.scale,viewport:document.querySelector('meta[name=viewport]').content})"));
            check(Math.abs(viewport.getDouble("scale") - 1) < .01, "initial visual viewport scale is one");
            check(viewport.getString("viewport").contains("user-scalable=no"), "page viewport cannot zoom");
            check(Boolean.TRUE.equals(evaluate("(function(){const e=new WheelEvent('wheel',{ctrlKey:true,deltaY:-100,cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()")), "Ctrl-wheel zoom cancelled");
            check(Boolean.TRUE.equals(evaluate("(function(){const e=new KeyboardEvent('keydown',{ctrlKey:true,key:'+',cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()")), "keyboard page zoom cancelled");
            evaluate("(function(){document.querySelectorAll('dialog[open]').forEach(d=>d.close());const p=document.createElement('div');p.id='apk-touch-pad';p.style.cssText='position:fixed;inset:0;z-index:2147483647;touch-action:none';window.apkPointers=[];window.apkTouchCounts=[];document.addEventListener('pointerdown',e=>apkPointers.push(e.pointerId),true);document.addEventListener('touchstart',e=>apkTouchCounts.push(e.touches.length),{capture:true,passive:true});document.body.append(p);return true;})()");
            int[] nativePointers = new int[1];
            runOnMainSync(() -> webView.setOnTouchListener((view, event) -> { nativePointers[0] = Math.max(nativePointers[0], event.getPointerCount()); return false; }));
            SystemClock.sleep(600);
            long down = SystemClock.uptimeMillis();
            pointer(down, MotionEvent.ACTION_DOWN, new float[][]{{450, 300}});
            pointer(down, MotionEvent.ACTION_POINTER_DOWN | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), new float[][]{{450, 300}, {650, 300}});
            for (int i = 1; i <= 8; i++) pointer(down, MotionEvent.ACTION_MOVE, new float[][]{{450 - i * 20, 300}, {650 + i * 20, 300}});
            pointer(down, MotionEvent.ACTION_POINTER_UP | (1 << MotionEvent.ACTION_POINTER_INDEX_SHIFT), new float[][]{{290, 300}, {810, 300}});
            pointer(down, MotionEvent.ACTION_UP, new float[][]{{290, 300}});
            SystemClock.sleep(300);
            report.putString("touchDebug", "nativePointers=" + nativePointers[0] + ", page=" + evaluate("JSON.stringify({pointers:apkPointers,touches:apkTouchCounts,width:innerWidth,height:innerHeight,focus:document.hasFocus(),pad:document.elementFromPoint(300,200)?.id})"));
            check(nativePointers[0] == 2, "native WebView receives both simultaneous fingers");
            check(((Number)evaluate("new Set(apkPointers).size")).intValue() >= 2, "two simultaneous fingers reach page input");
            check(Math.abs(((Number)evaluate("visualViewport.scale")).doubleValue() - 1) < .01, "pinch does not zoom the page");
            evaluate("document.querySelector('#apk-touch-pad').remove();true");
            evaluate("document.querySelector('meta[name=viewport]').content='width=device-width,initial-scale=2';true");
            SystemClock.sleep(300);
            check(Math.abs(((Number)evaluate("visualViewport.scale")).doubleValue() - 1) < .01, "viewport changes cannot leave page enlarged");
            evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector('.side-nav [data-route=prep]').click();true");
            runOnMainSync(() -> activity.onBackPressed()); SystemClock.sleep(350);
            check("home".equals(evaluate("document.querySelector('#lobby').dataset.page")), "Android back returns from preparation to lobby");
            evaluate("(function(){const d=document.createElement('dialog');d.id='apk-check-dialog';document.body.append(d);d.showModal();return true;})()");
            runOnMainSync(() -> activity.onBackPressed()); SystemClock.sleep(350);
            check(Boolean.FALSE.equals(evaluate("document.querySelector('#apk-check-dialog').open")), "Android back closes an open dialog");
            evaluate("document.querySelector('#apk-check-dialog').remove();true");
            runOnMainSync(() -> webView.loadUrl("https://meteor-web-connectivity-test.invalid/"));
            long retryEnd = SystemClock.uptimeMillis() + 20000;
            boolean[] retryVisible = new boolean[1];
            do {
                runOnMainSync(() -> { Button retry = findRetry(activity.getWindow().getDecorView()); retryVisible[0] = retry != null && retry.isShown(); });
                if (!retryVisible[0]) SystemClock.sleep(250);
            } while (!retryVisible[0] && SystemClock.uptimeMillis() < retryEnd);
            check(retryVisible[0], "connection failure offers native retry");
            runOnMainSync(() -> findRetry(activity.getWindow().getDecorView()).performClick());
            waitForPage();
            check(Boolean.TRUE.equals(evaluate("location.href.startsWith('https://linfengya.cn/lx/')")), "retry returns to the configured game URL");
            if (playGame) {
                evaluate("localStorage.setItem('meteor-web-original-v2',JSON.stringify({...JSON.parse(localStorage.getItem('meteor-web-original-v2')||'{}'),character:0,characterAppearance:'original',characterSelected:true,enemyCount:1,muted:true,quality:'low',showMobileQuality:false}));true");
                runOnMainSync(() -> webView.reload());
                SystemClock.sleep(1500); waitForPage();
                evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());document.querySelector('.side-nav [data-route=prep]').click();true");
                SystemClock.sleep(1000);
                evaluate("document.querySelector('#start-game').click();true");
                SystemClock.sleep(250);
                evaluate("document.querySelector('[data-training-audio=muted]')?.click();true");
                long gameEnd = SystemClock.uptimeMillis() + 180000;
                boolean ready = false;
                while (SystemClock.uptimeMillis() < gameEnd) {
                    if (Boolean.TRUE.equals(evaluate("document.querySelector('dialog[open]')?.dataset.kind==='match-failed'")))
                        throw new AssertionError("Game load failed: " + evaluate("document.querySelector('dialog[open]').innerText"));
                    ready = Boolean.TRUE.equals(evaluate("document.body.classList.contains('playing') && document.querySelector('#load-screen').classList.contains('hidden')"));
                    if (ready) break;
                    SystemClock.sleep(1000);
                }
                check(ready, "online training battle finishes loading inside the APK");
                check(Boolean.TRUE.equals(evaluate("(function(){const canvas=document.querySelector('#world'),gl=canvas.getContext('webgl2');return canvas.width>0&&canvas.height>0&&!!gl&&!gl.isContextLost();})()")), "battle canvas retains a live WebGL 2 context");
                check(Boolean.TRUE.equals(evaluate("getComputedStyle(document.querySelector('.touch-controls')).display!=='none'")), "mobile battle controls are visible");
                report.putString("battle", (String)evaluate("JSON.stringify({map:document.querySelector('#hud-map').textContent,width:document.querySelector('#world').width,height:document.querySelector('#world').height,scale:visualViewport.scale})"));
            }
            report.putString("status", "PASS");
            report.putString("checks", checks.toString());
            finish(Activity.RESULT_OK, report);
        } catch (Throwable error) {
            report.putString("status", "FAIL");
            report.putString("error", error.toString());
            report.putString("checks", checks.toString());
            finish(Activity.RESULT_CANCELED, report);
        }
    }
}
