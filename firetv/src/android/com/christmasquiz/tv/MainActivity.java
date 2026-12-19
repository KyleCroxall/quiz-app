package com.christmasquiz.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.DialogInterface;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.Locale;

/** The TV screen: a full-screen browser showing the quiz, driven by the Fire TV remote. */
public final class MainActivity extends Activity {
    private static final String HOST_URL = "http://127.0.0.1:3000/host?tv=1";

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean ttsReady;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int loadRetries;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_FULLSCREEN);
        WebView.setWebContentsDebuggingEnabled(true);

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(11, 31, 20));
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        setContentView(web);
        hideSystemBars();
        askForWifiName();

        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setTextZoom(100);
        ws.setSupportZoom(false);
        // Smoother on the stick: draw the page on the GPU, and keep it rendered even while a dialog covers it.
        web.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        ws.setOffscreenPreRaster(true);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.addJavascriptInterface(new Bridge(), "FireTV");

        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setOnCancelListener(d -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsConfirm(WebView view, String url, String message, final JsResult result) {
                AlertDialog dlg = new AlertDialog.Builder(MainActivity.this).setMessage(message)
                        .setPositiveButton("Yes", (d, w) -> result.confirm())
                        .setNegativeButton("No", (d, w) -> result.cancel())
                        .setOnCancelListener(d -> result.cancel()).create();
                dlg.setOnShowListener(d -> dlg.getButton(DialogInterface.BUTTON_POSITIVE).requestFocus());
                dlg.show();
                return true;
            }
            @Override public boolean onConsoleMessage(ConsoleMessage m) {
                Log.d(QuizApp.TAG, "page: " + m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !"127.0.0.1".equals(req.getUrl().getHost()); // stay on the quiz
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame() && loadRetries++ < 20) main.postDelayed(() -> web.loadUrl(HOST_URL), 1000);
            }
        });

        tts = new TextToSpeech(this, status -> {
            if (status != TextToSpeech.SUCCESS) return;
            int r = tts.setLanguage(Locale.UK);
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.US);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) {}
                @Override public void onDone(String id) { done(id); }
                @Override public void onError(String id) { done(id); }
                @Override public void onStop(String id, boolean interrupted) { done(id); }
                private void done(final String id) {
                    main.post(() -> js("window.__nativeTtsDone && __nativeTtsDone('" + id.replaceAll("[^a-z0-9]", "") + "')"));
                }
            });
            ttsReady = true;
        });

        QuizApp.whenReady(() -> {
            String err = QuizApp.startError();
            if (err != null) {
                web.loadDataWithBaseURL(null, "<body style='background:#0b1f14;color:#fff;font:28px sans-serif;padding:60px'><h1>🎄 Couldn't start the quiz</h1><p>"
                        + err.replace("<", "&lt;") + "</p><p>Try closing the app and opening it again.</p></body>", "text/html", "utf-8", null);
            } else {
                web.loadUrl(HOST_URL);
            }
        });
        web.requestFocus();
    }

    private void hideSystemBars() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private void js(String code) {
        if (web != null) web.evaluateJavascript(code, null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        String name = null;
        switch (e.getKeyCode()) {
            case KeyEvent.KEYCODE_MENU: name = "menu"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: case KeyEvent.KEYCODE_MEDIA_PLAY: case KeyEvent.KEYCODE_MEDIA_PAUSE: name = "playpause"; break;
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: case KeyEvent.KEYCODE_MEDIA_NEXT: name = "next"; break;
            case KeyEvent.KEYCODE_MEDIA_REWIND: case KeyEvent.KEYCODE_MEDIA_PREVIOUS: name = "rewind"; break;
            case KeyEvent.KEYCODE_BACK: name = "back"; break;
        }
        if (name != null) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) {
                final boolean isBack = name.equals("back");
                web.evaluateJavascript("(window.FireTVKey ? (FireTVKey('" + name + "'), 1) : 0)", v -> {
                    if (isBack && "0".equals(v)) finish(); // page not loaded: let Back close the app
                });
            }
            return true;
        }
        if (e.getKeyCode() == KeyEvent.KEYCODE_DPAD_CENTER) {
            // The browser understands Enter; the remote's middle button sends DPAD_CENTER.
            KeyEvent enter = new KeyEvent(e.getDownTime(), e.getEventTime(), e.getAction(), KeyEvent.KEYCODE_ENTER, e.getRepeatCount(), e.getMetaState());
            return web.dispatchKeyEvent(enter);
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();
        if (web != null) { web.onResume(); web.resumeTimers(); }
    }

    @Override
    protected void onPause() {
        if (web != null) { web.onPause(); web.pauseTimers(); }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    /** Called from the page as window.FireTV. */
    private final class Bridge {
        @JavascriptInterface public String version() { return BuildInfo.VERSION_NAME; }

        @JavascriptInterface public void exit() {
            main.post(() -> {
                QuizApp.stopServer();
                finishAndRemoveTask();
                main.postDelayed(() -> android.os.Process.killProcess(android.os.Process.myPid()), 400);
            });
        }

        @JavascriptInterface public boolean speak(String text, double rate, String id) {
            if (!ttsReady) return false;
            tts.setSpeechRate((float) Math.max(0.5, Math.min(2, rate)));
            return tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS;
        }

        @JavascriptInterface public void stopSpeaking() {
            if (ttsReady) tts.stop();
        }
    }

    // Lets the join screen say which Wi-Fi network to join (Android counts the network name as location).
    // Asked once; if it's refused, the join screen just doesn't name the network.
    private void askForWifiName() {
        try {
            if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED) return;
            android.content.SharedPreferences prefs = getSharedPreferences("quiz", MODE_PRIVATE);
            if (prefs.getBoolean("askedWifi", false)) return;
            prefs.edit().putBoolean("askedWifi", true).apply();
            requestPermissions(new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION}, 7);
        } catch (Throwable t) { Log.w("ChristmasQuiz", "Couldn't ask for the Wi-Fi name: " + t); }
    }
}
