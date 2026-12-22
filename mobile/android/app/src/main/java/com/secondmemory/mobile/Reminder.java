package com.secondmemory.mobile;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.work.*;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;

public final class Reminder extends Worker {
    public Reminder(Context ctx, WorkerParameters params) { super(ctx,params); }
    static void schedule(Context ctx, String time) {
        Calendar when = Calendar.getInstance();
        when.set(Calendar.HOUR_OF_DAY, Integer.parseInt(time.substring(0,2)));
        when.set(Calendar.MINUTE, Integer.parseInt(time.substring(3)));
        when.set(Calendar.SECOND,0);
        if (when.getTimeInMillis() <= System.currentTimeMillis()) when.add(Calendar.DATE,1);
        PeriodicWorkRequest work = new PeriodicWorkRequest.Builder(Reminder.class,24,TimeUnit.HOURS)
            .setInitialDelay(Math.max(0,when.getTimeInMillis()-System.currentTimeMillis()),TimeUnit.MILLISECONDS).build();
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("study",ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE,work);
    }
    @Override public Result doWork() {
        Context ctx=getApplicationContext();
        if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return Result.success();
        NotificationManager manager=ctx.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel("study","学习提醒",NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open=PendingIntent.getActivity(ctx,1,new Intent(ctx,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
        manager.notify(1,new Notification.Builder(ctx,"study").setContentTitle("Second Memory").setContentText("该回来背几个 SAT 单词了。")
            .setSmallIcon(android.R.drawable.ic_dialog_info).setAutoCancel(true).setContentIntent(open).build());
        return Result.success();
    }
}
