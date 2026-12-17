package com.streetwriters.notesnook;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.TextView;
import com.streetwriters.notesnook.datatypes.Note;

import java.util.HashSet;
import java.util.Set;


public class NotePreviewWidget extends AppWidgetProvider {
    static String OpenNoteId = "com.streetwriters.notesnook.OpenNoteId";
    static void updateAppWidget(Context context, AppWidgetManager appWidgetManager,
                                int appWidgetId) {
        String data = context.getSharedPreferences(WidgetUtils.PREFERENCES, Context.MODE_PRIVATE).getString(String.valueOf(appWidgetId), "");
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.note_widget);

        Note note = WidgetUtils.parseNote(data);
        if (note == null) {
            // Either the widget was never configured, or we lost the note it pointed at (ids
            // reassigned, data cleared). Point it back at the picker rather than leaving the user
            // with an inert widget they can only fix by deleting and re-adding it.
            views.setTextViewText(R.id.widget_title, context.getString(R.string.widget_note_unconfigured_title));
            views.setTextViewText(R.id.widget_body, context.getString(R.string.widget_note_unconfigured_body));
            views.setOnClickPendingIntent(R.id.open_note, getConfigurePendingIntent(context, appWidgetId));
            appWidgetManager.updateAppWidget(appWidgetId, views);
            return;
        }

        String body = note.getBody();
        if (body == null || body.trim().isEmpty()) body = note.getHeadline();
        if (body == null) body = "";

        views.setTextViewText(R.id.widget_title, note.getTitle());
        views.setTextViewText(R.id.widget_body, body);

        // The body takes the space the title leaves over. RemoteViews cannot measure text, so
        // estimate how many lines fit and let the TextView ellipsize at that point; this is what
        // lets a taller widget show more of the note instead of the same two lines.
        int maxLines = getBodyMaxLines(context, appWidgetManager, appWidgetId);
        views.setInt(R.id.widget_body, "setMaxLines", maxLines);
        views.setViewVisibility(R.id.widget_body,
                !body.trim().isEmpty() && maxLines > 0 ? View.VISIBLE : View.GONE);

        Intent intent = new Intent(context, MainActivity.class);
        intent.putExtra(OpenNoteId, note.getId());
        intent.setAction(Intent.ACTION_VIEW);
        intent.putExtra(RCTNNativeModule.IntentType, "OpenNote");
        intent.setData(Uri.parse("nn://note/" + note.getId()));
        PendingIntent pendingIntent = PendingIntent.getActivity(context, appWidgetId, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE, WidgetUtils.getActivityOptionsBundle());
        views.setOnClickPendingIntent(R.id.open_note, pendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
    }

    /**
     * Reopens the configure screen for this widget. The launcher's own "reconfigure" gesture is
     * hard to discover and not offered by every launcher, so an unconfigured widget needs its own
     * way back in.
     */
    private static PendingIntent getConfigurePendingIntent(Context context, int appWidgetId) {
        Intent intent = new Intent(context, NotePreviewConfigureActivity.class);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        // PendingIntent equality ignores extras, so the widget id has to be the request code for
        // each widget to get its own.
        return PendingIntent.getActivity(context, appWidgetId, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE,
                WidgetUtils.getActivityOptionsBundle());
    }

    // Keep these in sync with note_widget.xml: 12dp top + 4dp bottom padding, 4dp gap between the
    // title and the body, 8dp bottom padding inside the body, 16sp bold title, 14sp body.
    private static final float WIDGET_VERTICAL_PADDING_DP = 16f;
    private static final float BODY_TOP_MARGIN_DP = 4f;
    private static final float BODY_BOTTOM_PADDING_DP = 8f;
    private static final float TITLE_TEXT_SIZE_SP = 16f;
    private static final float BODY_TEXT_SIZE_SP = 14f;

    /**
     * Number of body lines that fit under the title at the widget's current height.
     */
    private static int getBodyMaxLines(Context context, AppWidgetManager appWidgetManager,
                                       int appWidgetId) {
        Bundle options = appWidgetManager.getAppWidgetOptions(appWidgetId);
        if (options == null) return 1;

        // The options bundle carries the smallest and largest height the widget can have
        // (typically landscape and portrait). Pick the bound for the current orientation.
        int height = options.getInt(isLandscape(context)
                ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT
                : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        // Not reported yet (the widget has just been placed): assume a single line is safe.
        if (height <= 0) return 1;

        // Use the real line heights (they already include the font scale) instead of a rough
        // multiplier, so we don't leave a whole line's worth of empty space at the bottom.
        float titleHeight = textLineHeightDp(context, TITLE_TEXT_SIZE_SP, true);
        float bodyLineHeight = textLineHeightDp(context, BODY_TEXT_SIZE_SP, false);

        int available = Math.round(height - WIDGET_VERTICAL_PADDING_DP
                - BODY_TOP_MARGIN_DP - BODY_BOTTOM_PADDING_DP - titleHeight);
        return Math.max(0, (int) Math.floor(available / bodyLineHeight));
    }

    private static float textLineHeightDp(Context context, float textSizeSp, boolean bold) {
        TextView text = new TextView(context);
        text.setTextSize(TypedValue.COMPLEX_UNIT_SP, textSizeSp);
        if (bold) text.setTypeface(Typeface.DEFAULT_BOLD);
        return text.getLineHeight() / context.getResources().getDisplayMetrics().density;
    }

    private static boolean isLandscape(Context context) {
        return context.getResources().getConfiguration().orientation
                == Configuration.ORIENTATION_LANDSCAPE;
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        // This used to do nothing at all, so resizing the widget left it rendered for its old size.
        updateAppWidget(context, appWidgetManager, appWidgetId);
    }

    /**
     * The note shown by each widget is stored in the "appPreview" preferences under its widget id.
     * When the system restores our widgets it hands out fresh ids, so unless we move the stored
     * notes over to the new ids the widgets are left permanently blank with no way to recover
     * other than removing and re-adding them.
     *
     * AppWidgetProvider calls onUpdate() with the new ids right after this, which re-renders them.
     */
    @Override
    public void onRestored(Context context, int[] oldWidgetIds, int[] newWidgetIds) {
        super.onRestored(context, oldWidgetIds, newWidgetIds);
        if (oldWidgetIds == null || newWidgetIds == null) return;

        int count = Math.min(oldWidgetIds.length, newWidgetIds.length);
        SharedPreferences preferences = context.getSharedPreferences("appPreview", Context.MODE_PRIVATE);

        // Read everything up front: an old id can collide with the new id of another widget.
        String[] notes = new String[count];
        Set<String> newKeys = new HashSet<>();
        for (int i = 0; i < count; i++) {
            notes[i] = preferences.getString(String.valueOf(oldWidgetIds[i]), "");
            newKeys.add(String.valueOf(newWidgetIds[i]));
        }

        SharedPreferences.Editor edit = preferences.edit();
        for (int i = 0; i < count; i++) {
            String oldKey = String.valueOf(oldWidgetIds[i]);
            if (!newKeys.contains(oldKey)) {
                edit.remove(oldKey);
            }
        }
        for (int i = 0; i < count; i++) {
            if (notes[i].isEmpty()) continue;
            edit.putString(String.valueOf(newWidgetIds[i]), notes[i]);
        }
        edit.apply();
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        super.onDeleted(context, appWidgetIds);
        SharedPreferences.Editor edit = context.getSharedPreferences("appPreview", Context.MODE_PRIVATE).edit();
        for (int id: appWidgetIds) {
            edit.remove(String.valueOf(id));
        }
        edit.apply();
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        // There may be multiple widgets active, so update all of them
        for (int appWidgetId : appWidgetIds) {
            updateAppWidget(context, appWidgetManager, appWidgetId);
        }
    }
}