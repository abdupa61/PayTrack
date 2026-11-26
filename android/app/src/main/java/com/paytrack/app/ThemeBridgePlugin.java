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
