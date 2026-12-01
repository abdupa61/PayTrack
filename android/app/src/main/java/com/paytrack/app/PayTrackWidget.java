package com.paytrack.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.content.ContextCompat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Ana ekran widget'ı. Uygulama her kayıt değişikliğinde özeti Capacitor Preferences'a
 * ("CapacitorStorage" / "paytrack_widget") yazar ve widget'ı yeniler; widget yalnızca okur.
 * İnternet kullanmaz.
 */
public class PayTrackWidget extends AppWidgetProvider {

    private static final String PREFS = "CapacitorStorage";
    private static final String KEY = "paytrack_widget";
    private static final int[][] ROWS = {
        {R.id.w_row1, R.id.w_row1_kalem, R.id.w_row1_tarih, R.id.w_row1_tutar},
        {R.id.w_row2, R.id.w_row2_kalem, R.id.w_row2_tarih, R.id.w_row2_tutar},
        {R.id.w_row3, R.id.w_row3_kalem, R.id.w_row3_tarih, R.id.w_row3_tutar},
    };

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews views = build(context);
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    /** Uygulamadan çağrılır: tüm widget örneklerini yeniler. */
    public static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, PayTrackWidget.class));
        if (ids == null || ids.length == 0) return;
        RemoteViews views = build(context);
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    private static RemoteViews build(Context context) {
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_paytrack);

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(context, 0, launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.w_root, pi);

        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY, null);
        if (raw == null) return v;
        try {
            JSONObject o = new JSONObject(raw);
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            int text = ContextCompat.getColor(context, R.color.w_text);
            int text2 = ContextCompat.getColor(context, R.color.w_text2);
            int rose = ContextCompat.getColor(context, R.color.w_rose);

            v.setTextViewText(R.id.w_donem, o.optString("donem", ""));
            v.setTextViewText(R.id.w_amount, o.optString("bekleyen", "—"));
            v.setTextViewText(R.id.w_alt, o.optString("alt", ""));
            v.setTextColor(R.id.w_alt, o.optInt("gecikmis", 0) > 0 ? rose : text2);

            JSONArray rows = o.optJSONArray("satirlar");
            int n = rows == null ? 0 : Math.min(rows.length(), ROWS.length);
            v.setViewVisibility(R.id.w_sep, n > 0 ? View.VISIBLE : View.GONE);
            for (int i = 0; i < ROWS.length; i++) {
                int[] r = ROWS[i];
                if (i >= n) {
                    v.setViewVisibility(r[0], View.GONE);
                    continue;
                }
                JSONObject row = rows.getJSONObject(i);
                String iso = row.optString("iso", "");
                boolean late = !iso.isEmpty() && iso.compareTo(today) < 0;
                boolean isToday = iso.equals(today);
                v.setViewVisibility(r[0], View.VISIBLE);
                v.setTextViewText(r[1], row.optString("kalem", ""));
                v.setTextViewText(r[2], isToday ? "Bugün" : row.optString("tarih", ""));
                v.setTextColor(r[2], late ? rose : text2);
                v.setTextViewText(r[3], row.optString("tutar", ""));
                v.setTextColor(r[3], late ? rose : text);
            }
        } catch (Exception e) {
            // Bozuk özet: varsayılan görünüm kalır
        }
        return v;
    }
}
