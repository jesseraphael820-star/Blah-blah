package com.divine.ai;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final int PICK = 1;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private final Net net = new Net();
    private final ExecutorService pool = Executors.newCachedThreadPool();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xff000000);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                // A tela só mostra o app; qualquer link abre no navegador.
                if (url.startsWith("https://") || url.startsWith("http://")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                try {
                    Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("image/*");
                    startActivityForResult(i, PICK);
                    return true;
                } catch (ActivityNotFoundException e) {
                    picker = null;
                    return false;
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == PICK && picker != null) {
            Uri u = res == RESULT_OK && data != null ? data.getData() : null;
            picker.onReceiveValue(u == null ? null : new Uri[] {u});
            picker = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack ? window.onBack() : false", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    @Override
    protected void onDestroy() {
        pool.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    private void reply(final String id, final int status, final String body) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (isDestroyed()) return;
                web.evaluateJavascript("window.onNative(" + JSONObject.quote(id) + "," + status + ","
                        + JSONObject.quote(body) + ")", null);
            }
        });
    }

    private static String message(Exception e) {
        return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
    }

    /** Única ponte com o JavaScript, que só roda de dentro do APK. */
    private class Bridge {
        @JavascriptInterface
        public void http(final String id, final String method, final String url, final String headers, final String body) {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (!url.startsWith("https://")) throw new Exception("Endereço inválido");
                        Map<String, String> h = new HashMap<String, String>();
                        JSONObject o = new JSONObject(headers);
                        for (Iterator<String> k = o.keys(); k.hasNext();) {
                            String name = k.next();
                            h.put(name, o.getString(name));
                        }
                        Net.Reply r = net.http(id, method, url, h, body.isEmpty() ? null : body, 300000);
                        reply(id, r.status, r.body);
                    } catch (Exception e) {
                        reply(id, 0, message(e));
                    }
                }
            });
        }

        @JavascriptInterface
        public void pc(final String id, final String host, final String code, final String body) {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        Net.Reply r = net.pc(id, host, code, body, 330000);
                        reply(id, r.status, r.body);
                    } catch (Exception e) {
                        reply(id, 0, message(e));
                    }
                }
            });
        }

        @JavascriptInterface
        public void cancel(final String id) {
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    net.cancel(id);
                }
            });
        }

        @JavascriptInterface
        public void copy(final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    ((ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE))
                            .setPrimaryClip(ClipData.newPlainText("Divine AI", text));
                }
            });
        }

        @JavascriptInterface
        public void keepScreenOn(final boolean on) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
    }
}
