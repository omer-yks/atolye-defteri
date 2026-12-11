package design.for3d.atolye;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.media.MediaScannerConnection;
import java.io.File;
import java.io.FileOutputStream;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Atölye Defteri: siteyi tam ekran açan Android kabuğu. İçerik güncellemeleri siteden gelir. */
public class MainActivity extends Activity {
    static final String HOME = "https://omer-yks.github.io/atolye-defteri/";
    static final String HOST = "omer-yks.github.io";
    static final String PATH = "/atolye-defteri";
    static final int REQ_FILE = 1, REQ_MIC = 2, REQ_STORE = 3;
    Object[] pendingSave;

    WebView web;
    ValueCallback<Uri[]> fileCb;
    PermissionRequest pendingPerm;
    final Map<String, ByteArrayOutputStream> dlData = new ConcurrentHashMap<>();
    final Map<String, String[]> dlMeta = new ConcurrentHashMap<>();
    Boolean darkNow = null;

    // İndirmeler: blob:/data: bağlantılarını yakalayıp uygulamaya parça parça yollar.
    static final String HOOK = "(function(){if(window.__atlAnd)return;window.__atlAnd=1;"
        + "function send(b,n){var r=new FileReader();r.onload=function(){var s=r.result,i=s.indexOf(',');var d=s.slice(i+1);"
        + "var id=AtolyeAndroid.begin(n||'dosya',b.type||'application/octet-stream');var N=1048576;"
        + "for(var k=0;k<d.length;k+=N)AtolyeAndroid.chunk(id,d.slice(k,k+N));AtolyeAndroid.end(id)};r.readAsDataURL(b)}"
        + "function grab(a){if(!a||!a.hasAttribute||!a.hasAttribute('download'))return false;var h=a.href||'';"
        + "if(h.indexOf('blob:')!==0&&h.indexOf('data:')!==0)return false;"
        + "fetch(h).then(function(x){return x.blob()}).then(function(b){send(b,a.getAttribute('download'))})"
        + ".catch(function(e){AtolyeAndroid.fail(String(e))});return true}"
        + "var oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(grab(this))return;return oc.apply(this,arguments)};"
        + "document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a[download]');if(a&&grab(a))e.preventDefault()},true);"
        + "function th(){var r=document.documentElement,t=r.getAttribute('data-theme');"
        + "AtolyeAndroid.theme(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))}"
        + "th();new MutationObserver(th).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});"
        + "try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',th)}catch(e){}"
        + "})();";

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        applyBars(isSystemDark());
        web = new WebView(this);
        web.setBackgroundColor(isSystemDark() ? Color.parseColor("#161B26") : Color.parseColor("#EDF1F7"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " AtolyeDefteriAndroid/" + BuildConfig.VERSION_NAME);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Bridge(), "AtolyeAndroid");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (!r.isForMainFrame()) return false;
                Uri u = r.getUrl();
                String sc = u.getScheme();
                if ("file".equals(sc)) return false;
                if (("https".equals(sc) || "http".equals(sc)) && HOST.equals(u.getHost())
                        && u.getPath() != null && u.getPath().startsWith(PATH)) return false;
                openOutside(u);
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                v.evaluateJavascript(HOOK, null);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadUrl("file:///android_asset/offline.html");
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                List<String> mimes = new ArrayList<>();
                boolean any = false;
                String[] acc = p.getAcceptTypes();
                if (acc != null) for (String a : acc) {
                    if (a == null) continue;
                    for (String t : a.split(",")) {
                        t = t.trim();
                        if (t.isEmpty()) continue;
                        if (t.contains("/")) mimes.add(t); else any = true;
                    }
                }
                if (mimes.isEmpty() || any) i.setType("*/*");
                else if (mimes.size() == 1) i.setType(mimes.get(0));
                else { i.setType("*/*"); i.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toArray(new String[0])); }
                if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "Dosya seç"), REQ_FILE);
                } catch (ActivityNotFoundException ex) {
                    fileCb = null;
                    Toast.makeText(MainActivity.this, "Dosya seçici bulunamadı", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(final PermissionRequest r) {
                runOnUiThread(() -> {
                    if (!Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) { r.deny(); return; }
                    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                    } else {
                        pendingPerm = r;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_MIC);
                    }
                });
            }
        });

        web.setDownloadListener((url, ua, cd, mime, len) -> {
            if (url.startsWith("http")) openOutside(Uri.parse(url));
        });

        if (saved != null) web.restoreState(saved);
        else web.loadUrl(HOME);
        checkWebView();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    void openOutside(Uri u) {
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); }
        catch (Exception e) { Toast.makeText(this, "Açılamadı: " + u, Toast.LENGTH_SHORT).show(); }
    }

    boolean isSystemDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }

    void applyBars(boolean dark) {
        if (darkNow != null && darkNow == dark) return;
        darkNow = dark;
        Window w = getWindow();
        int c = dark ? Color.parseColor("#161B26") : Color.parseColor("#EDF1F7");
        w.setStatusBarColor(c);
        w.setNavigationBarColor(c);
        View d = w.getDecorView();
        int f = d.getSystemUiVisibility();
        int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
        if (Build.VERSION.SDK_INT < 26 && !dark) w.setNavigationBarColor(Color.BLACK);
        d.setSystemUiVisibility(dark ? (f & ~light) : (f | light));
        if (web != null) web.setBackgroundColor(c);
    }

    void checkWebView() {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            PackageInfo p = WebView.getCurrentWebViewPackage();
            if (p == null || p.versionName == null) return;
            int major = Integer.parseInt(p.versionName.split("\\.")[0]);
            if (major >= 111) return;
            new AlertDialog.Builder(this)
                .setTitle("Android System WebView eski")
                .setMessage("Uygulamanın düzgün görünmesi için Play Store'dan “Android System WebView” ve “Chrome”u güncelle. (Şu an: " + p.versionName + ")")
                .setPositiveButton("Play Store", (x, y) -> openOutside(Uri.parse("market://details?id=com.google.android.webview")))
                .setNegativeButton("Sonra", null)
                .show();
        } catch (Exception ignored) { }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_FILE || fileCb == null) return;
        Uri[] out = null;
        if (res == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                int n = data.getClipData().getItemCount();
                out = new Uri[n];
                for (int i = 0; i < n; i++) out[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) {
                out = new Uri[]{data.getData()};
            }
        }
        fileCb.onReceiveValue(out);
        fileCb = null;
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        super.onRequestPermissionsResult(req, perms, res);
        if (req == REQ_STORE) {
            Object[] p = pendingSave; pendingSave = null;
            if (p != null && res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) saveDownload((String) p[0], (String) p[1], (byte[]) p[2]);
            else Toast.makeText(this, "Dosyayı kaydetmek için depolama izni gerekiyor", Toast.LENGTH_LONG).show();
            return;
        }
        if (req != REQ_MIC || pendingPerm == null) return;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED)
            pendingPerm.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else {
            pendingPerm.deny();
            Toast.makeText(this, "Mikrofon izni verilmedi. Ayarlar → Uygulamalar → Atölye Defteri → İzinler", Toast.LENGTH_LONG).show();
        }
        pendingPerm = null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("(function(){var d=[].slice.call(document.querySelectorAll('dialog[open]')).pop();"
            + "if(!d)return 0;var e=new Event('cancel',{cancelable:true});d.dispatchEvent(e);if(!e.defaultPrevented)d.close();return 1})()", v -> {
            if ("1".equals(v)) return;
            if (web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }

    @Override
    protected void onResume() { super.onResume(); if (web != null) web.onResume(); }

    @Override
    protected void onPause() { if (web != null) web.onPause(); CookieManager.getInstance().flush(); super.onPause(); }

    void saveDownload(String name, String mime, byte[] bytes) {
        if (Build.VERSION.SDK_INT < 29) { saveLegacy(name, mime, bytes); return; }
        try {
            ContentValues cv = new ContentValues();
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, mime);
            cv.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Atölye Defteri");
            cv.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) throw new Exception("kayıt yeri açılamadı");
            try (OutputStream os = getContentResolver().openOutputStream(uri)) { os.write(bytes); }
            cv.clear();
            cv.put(MediaStore.Downloads.IS_PENDING, 0);
            getContentResolver().update(uri, cv, null, null);
            savedDialog(name, mime, uri);
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(this, "Kaydedilemedi: " + e.getMessage(), Toast.LENGTH_LONG).show());
        }
    }

    void saveLegacy(String name, String mime, byte[] bytes) {
        if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            pendingSave = new Object[]{name, mime, bytes};
            runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, REQ_STORE));
            return;
        }
        try {
            File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Atölye Defteri");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("klasör açılamadı");
            File f = new File(dir, name);
            int k = 1;
            while (f.exists()) { int dot = name.lastIndexOf('.'); f = new File(dir, (dot > 0 ? name.substring(0, dot) : name) + " (" + (k++) + ")" + (dot > 0 ? name.substring(dot) : "")); }
            try (FileOutputStream os = new FileOutputStream(f)) { os.write(bytes); }
            MediaScannerConnection.scanFile(this, new String[]{f.getAbsolutePath()}, new String[]{mime}, (path, uri) -> savedDialog(name, mime, uri));
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(this, "Kaydedilemedi: " + e.getMessage(), Toast.LENGTH_LONG).show());
        }
    }

    void savedDialog(String name, String mime, Uri fu) {
        if (fu == null) { runOnUiThread(() -> Toast.makeText(this, name + " İndirilenler / Atölye Defteri klasörüne kaydedildi", Toast.LENGTH_LONG).show()); return; }
        try {
            runOnUiThread(() -> new AlertDialog.Builder(this)
                .setTitle("İndirildi")
                .setMessage(name + "\n\nİndirilenler / Atölye Defteri klasörüne kaydedildi.")
                .setPositiveButton("Aç", (x, y) -> {
                    Intent i = new Intent(Intent.ACTION_VIEW);
                    i.setDataAndType(fu, mime);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    try { startActivity(i); } catch (Exception e) { Toast.makeText(this, "Bu dosyayı açacak uygulama yok", Toast.LENGTH_SHORT).show(); }
                })
                .setNeutralButton("Paylaş", (x, y) -> {
                    Intent i = new Intent(Intent.ACTION_SEND);
                    i.setType(mime);
                    i.putExtra(Intent.EXTRA_STREAM, fu);
                    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(i, name));
                })
                .setNegativeButton("Tamam", null)
                .show());
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(this, "Kaydedilemedi: " + e.getMessage(), Toast.LENGTH_LONG).show());
        }
    }

    class Bridge {
        @JavascriptInterface
        public String begin(String name, String mime) {
            String id = UUID.randomUUID().toString();
            dlData.put(id, new ByteArrayOutputStream());
            dlMeta.put(id, new String[]{name == null || name.isEmpty() ? "dosya" : name.replace('/', '-'), mime == null || mime.isEmpty() ? "application/octet-stream" : mime});
            return id;
        }

        @JavascriptInterface
        public void chunk(String id, String b64) {
            ByteArrayOutputStream o = dlData.get(id);
            if (o == null) return;
            byte[] b = Base64.decode(b64, Base64.DEFAULT);
            o.write(b, 0, b.length);
        }

        @JavascriptInterface
        public void end(String id) {
            ByteArrayOutputStream o = dlData.remove(id);
            String[] m = dlMeta.remove(id);
            if (o == null || m == null) return;
            saveDownload(m[0], m[1], o.toByteArray());
        }

        @JavascriptInterface
        public void fail(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "İndirilemedi: " + msg, Toast.LENGTH_LONG).show());
        }

        @JavascriptInterface
        public void theme(boolean dark) {
            runOnUiThread(() -> applyBars(dark));
        }

        @JavascriptInterface
        public String version() { return BuildConfig.VERSION_NAME; }
    }
}
