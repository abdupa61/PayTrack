package com.paytrack.app;

import android.content.Intent;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;
import android.provider.Settings;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Sistem çubuklarının arkasında kalan pencere alanını uygulama temasına göre boyar.
 * Eski WebView sürümlerinde Capacitor içeriği çubukların arasına sığdırır; o durumda
 * üst/alt boşluklarda görünen renk bu pencere arka planıdır.
 */
@CapacitorPlugin(name = "ThemeBridge")
public class ThemeBridgePlugin extends Plugin {

    @PluginMethod
    public void setWindowColors(PluginCall call) {
        final int top;
        final int bottom;
        try {
            top = Color.parseColor(call.getString("top", "#F3F4F9"));
            bottom = Color.parseColor(call.getString("bottom", "#FFFFFF"));
        } catch (IllegalArgumentException e) {
            call.reject("Geçersiz renk");
            return;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().getDecorView().setBackground(new SplitDrawable(top, bottom));
            call.resolve();
        });
    }

    /** Uygulamanın Android bildirim ayarları ekranını açar (izin reddedildiğinde kullanılır). */
    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    // Parmak izi/yüz (zayıf biyometri dahil) veya telefonun ekran kilidi (PIN/desen/şifre)
    private static final int AUTHENTICATORS =
        BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;

    /** Telefonda kullanılabilir bir kilit (biyometri veya ekran kilidi) var mı? */
    @PluginMethod
    public void biometricStatus(PluginCall call) {
        int res = BiometricManager.from(getContext()).canAuthenticate(AUTHENTICATORS);
        JSObject ret = new JSObject();
        ret.put("available", res == BiometricManager.BIOMETRIC_SUCCESS);
        call.resolve(ret);
    }

    /** Sistem doğrulama penceresini açar; başarılıysa resolve, iptal/hata durumunda reject. */
    @PluginMethod
    public void authenticate(PluginCall call) {
        final String title = call.getString("title", "PayTrack");
        final String subtitle = call.getString("subtitle", "");
        getActivity().runOnUiThread(() -> {
            try {
                FragmentActivity activity = (FragmentActivity) getActivity();
                BiometricPrompt prompt = new BiometricPrompt(activity, ContextCompat.getMainExecutor(getContext()),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                            call.resolve();
                        }

                        @Override
                        public void onAuthenticationError(int code, CharSequence msg) {
                            call.reject(String.valueOf(msg), String.valueOf(code));
                        }
                        // onAuthenticationFailed: tek başarısız deneme; pencere açık kalır, sonuç beklenir
                    });
                BiometricPrompt.PromptInfo.Builder info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle(title)
                    .setAllowedAuthenticators(AUTHENTICATORS);
                if (!subtitle.isEmpty()) info.setSubtitle(subtitle);
                prompt.authenticate(info.build());
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    /** Ana ekran widget'ını yeniden çizer (özet uygulama tarafından önceden kaydedilir). */
    @PluginMethod
    public void updateWidget(PluginCall call) {
        PayTrackWidget.updateAll(getContext());
        call.resolve();
    }

    /** Üst yarısı bir renk, alt yarısı başka renk olan düz arka plan. */
    private static class SplitDrawable extends Drawable {
        private final Paint paint = new Paint();
        private final int top;
        private final int bottom;

        SplitDrawable(int top, int bottom) {
            this.top = top;
            this.bottom = bottom;
        }

        @Override
        public void draw(Canvas canvas) {
            Rect b = getBounds();
            int mid = b.centerY();
            paint.setColor(top);
            canvas.drawRect(b.left, b.top, b.right, mid, paint);
            paint.setColor(bottom);
            canvas.drawRect(b.left, mid, b.right, b.bottom, paint);
        }

        @Override
        public void setAlpha(int alpha) {}

        @Override
        public void setColorFilter(ColorFilter colorFilter) {}

        @Override
        public int getOpacity() {
            return PixelFormat.OPAQUE;
        }
    }
}
