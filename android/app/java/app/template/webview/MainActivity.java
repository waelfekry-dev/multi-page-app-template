package app.template.webview;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.content.ActivityNotFoundException;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * غلاف بسيط: يعرض الموقع داخل WebView، ويعرض رقم الإصدار دائماً،
 * وزر التحديث ينزّل نسخة أحدث ويثبّتها فوق الحالية (نفس التوقيع ورقم إصدار أعلى).
 */
public class MainActivity extends Activity {

    private static final String START_URL = "https://waelfekry-dev.github.io/multi-page-app-template/";
    private static final String VERSION_URL = START_URL + "android/version.json";
    // بصمة شهادة التوقيع المقبولة: أي APK بشهادة غير دي بيترفض قبل التثبيت.
    private static final String EXPECTED_CERT_SHA256 = "b298699d75659720de459f97f80f4777a32452ab0e6a3ce6c02115290ada3df1";

    private WebView web;
    private TextView chip;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String versionName = "1.0.0";
    // منتقي الملفات: من غيره <input type="file"> ما بيفتحش حاجة جوه التطبيق (رفع صورة التحويل).
    private static final int REQUEST_FILE_CHOOSER = 4201;
    private ValueCallback<Uri[]> fileCallback;
    private int versionCode = 1;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        readVersion();

        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setUserAgentString(settings.getUserAgentString() + " Shell/" + versionName + " (" + versionCode + ")");
        // الكاش العادي، بس بيتفضّى أول ما إصدار الموقع يتغير عشان ملفات زي pay-shared.js ما تعلقش على نسخة قديمة.
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        // مفيش وصول لملفات الجهاز ولا محتوى محلي من صفحات الويب.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        // الروابط اللي برّه الموقع (واتساب، تليفون، ميل) بتتفتح برّه، ولو مفيش تطبيق بيفتحها مايحصلش كراش.
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleExternalUrl(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
                return request != null && handleExternalUrl(request.getUrl() != null ? request.getUrl().toString() : "");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) {
                    fileCallback.onReceiveValue(null);
                }
                fileCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("image/*");
                    String[] accepted = params != null ? params.getAcceptTypes() : null;
                    if (accepted != null && accepted.length > 0 && accepted[0] != null && accepted[0].contains("image")) {
                        intent.setType("image/*");
                    }
                    startActivityForResult(Intent.createChooser(intent, "اختار صورة التحويل"), REQUEST_FILE_CHOOSER);
                    return true;
                } catch (ActivityNotFoundException error) {
                    // من غير onReceiveValue(null) الحقل بيفضل معلّق وزرار الصورة بيموت لحد ما التطبيق يتقفل.
                    fileCallback = null;
                    callback.onReceiveValue(null);
                    toast("مفيش تطبيق بيفتح الصور على الجهاز");
                    return false;
                } catch (Exception error) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                    toast("تعذر فتح اختيار الصور. جرّب تاني");
                    return false;
                }
            }
        });
        web.loadUrl(START_URL);
        syncWebCache();
        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        chip = new TextView(this);
        chip.setText("⟳  v" + versionName);
        chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        chip.setTextColor(Color.WHITE);
        chip.setGravity(Gravity.CENTER);
        chip.setPadding(dp(10), dp(6), dp(10), dp(6));
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(Color.parseColor("#CC16307B"));
        pill.setCornerRadius(dp(20));
        pill.setStroke(dp(1), Color.parseColor("#66FFFFFF"));
        chip.setBackground(pill);
        chip.setElevation(dp(6));
        FrameLayout.LayoutParams chipParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        chipParams.gravity = Gravity.TOP | Gravity.START;
        chipParams.setMargins(dp(10), dp(28), dp(10), dp(10));
        root.addView(chip, chipParams);

        chip.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View view) {
                checkForUpdate();
            }
        });
        chip.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View view) {
                Toast.makeText(MainActivity.this,
                        "الإصدار " + versionName + " (رقم " + versionCode + ")", Toast.LENGTH_LONG).show();
                return true;
            }
        });

        // شارة الإصدار تختفي بعد ٤ ثواني عشان ما تغطيش عنوان الصفحة،
        // وترجع بالضغط المطوّل في أي مكان على الشاشة.
        web.setOnLongClickListener(new View.OnLongClickListener() {
            @Override
            public boolean onLongClick(View view) {
                showChip();
                return true;
            }
        });
        chip.postDelayed(new Runnable() {
            @Override
            public void run() {
                hideChip();
            }
        }, 4000);

        setContentView(root);
    }

    private void readVersion() {
        try {
            versionName = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            versionCode = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception ignored) {
            // تبقى القيم الافتراضية
        }
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density);
    }

    private void hideChip() {
        if (chip == null) return;
        chip.animate().alpha(0f).setDuration(220).withEndAction(new Runnable() {
            @Override
            public void run() {
                chip.setVisibility(View.GONE);
            }
        }).start();
    }

    private void showChip() {
        if (chip == null) return;
        chip.setVisibility(View.VISIBLE);
        chip.animate().alpha(1f).setDuration(160).start();
        chip.postDelayed(new Runnable() {
            @Override
            public void run() {
                hideChip();
            }
        }, 6000);
    }

    private void setChipText(final String text) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                chip.setText(text);
            }
        });
    }

    private void toast(final String text) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, text, Toast.LENGTH_LONG).show();
            }
        });
    }

    private void checkForUpdate() {
        setChipText("⟳  جارٍ الفحص…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(VERSION_URL).openConnection();
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(15000);
                    connection.setRequestProperty("Cache-Control", "no-cache");
                    InputStream in = connection.getInputStream();
                    StringBuilder body = new StringBuilder();
                    byte[] buffer = new byte[4096];
                    int read;
                    while ((read = in.read(buffer)) > 0) body.append(new String(buffer, 0, read, "UTF-8"));
                    in.close();
                    JSONObject json = new JSONObject(body.toString());
                    final int remoteCode = json.optInt("versionCode", versionCode);
                    final String remoteName = json.optString("versionName", versionName);
                    final String apkUrl = json.optString("apkUrl", "");
                    final String apkSha = json.optString("sha256", "");
                    if (remoteCode <= versionCode || apkUrl.length() == 0) {
                        setChipText("⟳  v" + versionName);
                        toast("أنت على أحدث إصدار (v" + versionName + ")");
                        return;
                    }
                    if (!isAllowedApkUrl(apkUrl)) {
                        setChipText("⟳  v" + versionName);
                        toast("رابط التحديث مش على موقع التطبيق، فما تمش التنزيل.");
                        return;
                    }
                    toast("يوجد تحديث " + remoteName + " — جارٍ التنزيل");
                    downloadAndInstall(apkUrl, remoteName, apkSha);
                } catch (Exception error) {
                    setChipText("⟳  v" + versionName);
                    toast("تعذر فحص التحديث: " + error.getMessage());
                } finally {
                    if (connection != null) connection.disconnect();
                }
            }
        }).start();
    }

    private void downloadAndInstall(String apkUrl, String remoteName, String expectedSha) {
        try {
            File target = new File(getCacheDir(), "update.apk");
            HttpURLConnection connection = (HttpURLConnection) new URL(apkUrl).openConnection();
            connection.setConnectTimeout(20000);
            connection.setReadTimeout(30000);
            connection.setRequestProperty("Cache-Control", "no-cache");
            connection.connect();
            int total = connection.getContentLength();
            InputStream in = connection.getInputStream();
            FileOutputStream out = new FileOutputStream(target);
            byte[] buffer = new byte[8192];
            int read;
            long done = 0;
            while ((read = in.read(buffer)) > 0) {
                out.write(buffer, 0, read);
                done += read;
                if (total > 0) setChipText("⟳  " + (done * 100 / total) + "%");
            }
            out.close();
            in.close();
            connection.disconnect();
            setChipText("⟳  v" + versionName);
            // مفيش تثبيت من غير بصمة مطابقة: البصمة بتمنع أي ملف متبدّل أو تالف.
            if (expectedSha == null || expectedSha.trim().length() != 64) {
                target.delete();
                toast("التحديث مش موقّع ببصمة، فما تمش التثبيت. حمّل التطبيق من اللينك الرسمي.");
                return;
            }
            String actualSha;
            try {
                actualSha = sha256Of(target);
            } catch (Exception error) {
                target.delete();
                toast("تعذر التحقق من ملف التحديث. جرّب تاني.");
                return;
            }
            if (!actualSha.equalsIgnoreCase(expectedSha.trim())) {
                target.delete();
                toast("ملف التحديث تالف أو مش أصلي (البصمة مش مطابقة)، فما تمش التثبيت. جرّب تاني.");
                return;
            }
            if (!certMatches(target)) {
                target.delete();
                toast("شهادة توقيع التحديث مش مطابقة لشهادة التطبيق، فما تمش التثبيت.");
                return;
            }
            installApk(target, remoteName);
        } catch (Exception error) {
            setChipText("⟳  v" + versionName);
            toast("تعذر تنزيل التحديث: " + error.getMessage());
        }
    }

    // رابط التحديث لازم يكون على نطاق الموقع نفسه وبنفس المسار.
    private static boolean isAllowedApkUrl(String url) {
        try {
            Uri u = Uri.parse(url);
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            String path = u.getPath() == null ? "" : u.getPath();
            return "https".equals(scheme) && ALLOWED_HOST.equals(host) && path.startsWith(ALLOWED_PATH);
        } catch (Exception error) {
            return false;
        }
    }

    // شهادة توقيع الـAPK المنزّل لازم تطابق البصمة المثبتة في الكود.
    private boolean certMatches(File apk) {
        try {
            android.content.pm.PackageManager pm = getPackageManager();
            int flags = Build.VERSION.SDK_INT >= 28
                    ? android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES
                    : android.content.pm.PackageManager.GET_SIGNATURES;
            android.content.pm.PackageInfo info = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
            if (info == null) return false;
            byte[] signature;
            if (Build.VERSION.SDK_INT >= 28) {
                if (info.signingInfo == null) return false;
                android.content.pm.Signature[] signers = info.signingInfo.getApkContentsSigners();
                if (signers == null || signers.length == 0) return false;
                signature = signers[0].toByteArray();
            } else {
                if (info.signatures == null || info.signatures.length == 0) return false;
                signature = info.signatures[0].toByteArray();
            }
            java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
            digest.update(signature);
            StringBuilder hex = new StringBuilder();
            for (byte b : digest.digest()) hex.append(String.format("%02x", b));
            return EXPECTED_CERT_SHA256.equalsIgnoreCase(hex.toString());
        } catch (Exception error) {
            return false;
        }
    }

    private static String sha256Of(File file) throws Exception {
        java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
        java.io.FileInputStream in = new java.io.FileInputStream(file);
        try {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = in.read(buffer)) > 0) digest.update(buffer, 0, read);
        } finally {
            in.close();
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    private void installApk(File apk, String remoteName) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            toast("اسمح بتثبيت التطبيقات من هذا المصدر ثم اضغط ⟳ مرة أخرى");
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()));
            settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(settings);
            return;
        }
        Uri uri = ApkProvider.uriFor(this, apk);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(uri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        toast("تثبيت الإصدار " + remoteName);
        startActivity(intent);
    }

    // الموقع المسموح بس: نفس النطاق ونفس المسار، مقارنة كاملة مش contains.
    private static final String ALLOWED_HOST = "waelfekry-dev.github.io";
    private static final String ALLOWED_PATH = "/multi-page-app-template/";

    private static boolean isAllowedSite(String url) {
        try {
            Uri u = Uri.parse(url);
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase();
            if (!"https".equals(scheme)) return false;
            if (!ALLOWED_HOST.equals(host)) return false;
            String path = u.getPath() == null ? "/" : u.getPath();
            return path.equals("/multi-page-app-template") || path.startsWith(ALLOWED_PATH);
        } catch (Exception error) {
            return false;
        }
    }

    // المخططات اللي مسموح تخرج للمتصفح أو تطبيق تاني. أي مخطط غير دول بيترفض.
    private static boolean isExternalScheme(String scheme) {
        return "https".equals(scheme) || "http".equals(scheme) || "tel".equals(scheme)
                || "mailto".equals(scheme) || "sms".equals(scheme) || "whatsapp".equals(scheme);
    }

    // الموقع بيتحمّل جوه التطبيق. أي حاجة تانية بتتفتح برّه، وأي مخطط غريب بيترفض.
    private boolean handleExternalUrl(String url) {
        if (url == null || url.isEmpty()) return true;
        if (isAllowedSite(url)) return false;
        String scheme;
        Uri parsed;
        try {
            parsed = Uri.parse(url);
            scheme = parsed.getScheme() == null ? "" : parsed.getScheme().toLowerCase();
        } catch (Exception error) {
            return true;
        }
        if (!isExternalScheme(scheme)) {
            toast("الرابط ده مش مسموح جوه التطبيق");
            return true;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, parsed);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException missing) {
            return openInBrowser(url);
        } catch (Exception error) {
            return openInBrowser(url);
        }
    }

    private boolean openInBrowser(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (Exception error) {
            toast("مفيش تطبيق يفتح الرابط ده على الجهاز");
            return true;
        }
    }

    // إصدار الموقع اتغير؟ بنمسح كاش الـWebView مرة واحدة عشان التحديث يوصل فورًا.
    private void syncWebCache() {
        new Thread(new Runnable() {
            @Override
            public void run() {
                HttpURLConnection connection = null;
                try {
                    connection = (HttpURLConnection) new URL(START_URL + "version.json").openConnection();
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(15000);
                    connection.setRequestProperty("Cache-Control", "no-cache");
                    InputStream in = connection.getInputStream();
                    StringBuilder body = new StringBuilder();
                    byte[] buffer = new byte[2048];
                    int read;
                    while ((read = in.read(buffer)) > 0) body.append(new String(buffer, 0, read, "UTF-8"));
                    in.close();
                    JSONObject json = new JSONObject(body.toString());
                    final String webVersion = json.optString("version", json.optString("versionName", ""));
                    if (webVersion.isEmpty()) return;
                    String seen = getSharedPreferences("shell", MODE_PRIVATE).getString("webVersion", "");
                    if (webVersion.equals(seen)) return;
                    getSharedPreferences("shell", MODE_PRIVATE).edit().putString("webVersion", webVersion).apply();
                    if (seen.isEmpty()) return;
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web == null) return;
                            web.clearCache(true);
                            web.clearHistory();
                            web.loadUrl(START_URL);
                        }
                    });
                } catch (Exception ignored) {
                    // الفحص اختياري: لو فشل بنكمل بالكاش العادي.
                } finally {
                    if (connection != null) connection.disconnect();
                }
            }
        }).start();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQUEST_FILE_CHOOSER) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getData() != null) {
                    result = new Uri[] { data.getData() };
                } else if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    result = new Uri[count];
                    for (int i = 0; i < count; i += 1) {
                        result[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            if (fileCallback != null) {
                fileCallback.onReceiveValue(result);
                fileCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
            return;
        }
        super.onBackPressed();
    }
}
