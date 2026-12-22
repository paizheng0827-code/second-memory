package com.secondmemory.mobile;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.os.Bundle;
import android.os.Build;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.*;
import android.view.*;
import androidx.credentials.*;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.ClearCredentialException;
import com.google.android.libraries.identity.googleid.*;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private final ExecutorService jobs=Executors.newSingleThreadExecutor();
    private WebView web;
    private TextToSpeech voice;
    private boolean voiceReady;
    private SQLiteDatabase database;
    private int notificationJob;
    private String reminderTime;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web=new WebView(this);
        web.setOnApplyWindowInsetsListener((v,insets)->{
            v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(web);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r) { return true; }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r) {
                String url=r.getUrl().toString();
                if (url.equals("https://api.openai.com/v1/responses") && !r.isForMainFrame()) return null;
                if (url.startsWith(ORIGIN)) {
                    String file=url.substring(ORIGIN.length());
                    if (file.matches("[A-Za-z0-9.-]+\\.(js|css|html)")) {
                        String mime=file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":"text/html";
                        try { return new WebResourceResponse(mime,"UTF-8",getAssets().open("www/"+file)); }
                        catch(IOException ignored) {}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        voice=new TextToSpeech(this, status -> {
            if(status!=TextToSpeech.SUCCESS || voice==null || voice.getVoices()==null) return;
            for (android.speech.tts.Voice option: voice.getVoices()) {
                if (Locale.US.equals(option.getLocale()) && !option.isNetworkConnectionRequired() && voice.setVoice(option)==TextToSpeech.SUCCESS) {
                    voiceReady=true; break;
                }
            }
            voice.setSpeechRate(0.87f);
        });
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener(){
            @Override public void onStart(String id) {}
            @Override public void onDone(String id){ reply(Integer.parseInt(id),true,null); }
            @Override public void onError(String id){ reply(Integer.parseInt(id),null,"语音不可用"); }
            @Override public void onStop(String id, boolean interrupted){reply(Integer.parseInt(id),false,null);}
        });
        web.addJavascriptInterface(new Bridge(),"SecondMemory");
        web.loadUrl(ORIGIN+"index.html");
    }
    private void reply(int id,Object data,String error) {
        String script="window.receiveNative("+id+","+JSONObject.wrap(data)+","+JSONObject.quote(error==null?"":error)+")";
        runOnUiThread(()->{ if(!isDestroyed()) web.evaluateJavascript(script,null); });
    }
    private class Bridge {
        @JavascriptInterface public void post(String message) {
            try {
                JSONObject req=new JSONObject(message);
                int id=req.getInt("id");
                String action=req.getString("action");
                if (action.equals("query")) {
                    jobs.execute(()->{ try { reply(id,query(req),null); } catch(Exception e) { reply(id,null,"无法查询离线词典，请检查可用空间。"); }});
                } else runOnUiThread(()->handle(id,action,req));
            } catch(JSONException ignored) {}
        }
    }
    private JSONArray query(JSONObject req) throws Exception {
        if(database==null) {
            File file=new File(getNoBackupFilesDir(),"dictionary-1.8.db");
            if(!file.exists()) {
                File temp=new File(getNoBackupFilesDir(),"dictionary.tmp");
                try (InputStream in=getAssets().open("dictionary.db"); FileOutputStream out=new FileOutputStream(temp)) {
                    byte[] block=new byte[65536]; int n;
                    while ((n=in.read(block))!=-1) out.write(block,0,n);
                }
                if (!temp.renameTo(file)) throw new IOException();
            }
            database=SQLiteDatabase.openDatabase(file.getAbsolutePath(),null,SQLiteDatabase.OPEN_READONLY|SQLiteDatabase.NO_LOCALIZED_COLLATORS);
        }
        String sql=req.getString("sql");
        if(!sql.startsWith("SELECT ")||sql.contains(";")||sql.length()>2500) throw new IllegalArgumentException();
        JSONArray args=req.getJSONArray("args"); String[] values=new String[args.length()];
        for(int i=0;i<values.length;i++) values[i]=args.getString(i);
        JSONArray rows=new JSONArray();
        try(Cursor c=database.rawQuery(sql,values)) {
            while(c.moveToNext() && rows.length()<4000){
                JSONObject row=new JSONObject();
                for(int i=0;i<c.getColumnCount();i++) {
                    if(c.getType(i)==Cursor.FIELD_TYPE_INTEGER) row.put(c.getColumnName(i),c.getLong(i));
                    else row.put(c.getColumnName(i),c.getString(i));
                }
                rows.put(row);
            }
        }
        return rows;
    }
    private void handle(int id,String action,JSONObject req) {
        try {
            switch(action) {
                case "status":reply(id,!getString(R.string.google_client_id).isEmpty(),null);break;
                case "login":login(id);break;
                case "logout":
                    CredentialManager.create(this).clearCredentialStateAsync(new ClearCredentialStateRequest(),null,getMainExecutor(),
                      new CredentialManagerCallback<Void,ClearCredentialException>() {
                        public void onResult(Void result) {reply(id,true,null);}
                        public void onError(ClearCredentialException e) {reply(id,true,null);}
                      });break;
                case "speak":
                    String text=req.optString("text");
                    if (!voiceReady||text.length()>160||voice.speak(text,TextToSpeech.QUEUE_FLUSH,null,String.valueOf(id))!=TextToSpeech.SUCCESS) reply(id,null,"请安装英语（美国）语音");
                    break;
                case "stop":voice.stop();reply(id,true,null);break;
                case "reminder":
                    reminderTime=req.getString("time");notificationJob=id;
                    if(Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
                        requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},21);
                    else { Reminder.schedule(this,reminderTime);reply(id,true,null); }
                    break;
                default:reply(id,null,"未知操作");
            }
        } catch(Exception e) { reply(id,null,"系统服务暂不可用。"); }
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==21 && results.length>0 && results[0]==PackageManager.PERMISSION_GRANTED){Reminder.schedule(this,reminderTime);reply(notificationJob,true,null);}
        else if(code==21) reply(notificationJob,null,"通知未授权");
    }
    private void login(int id) {
        GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(getString(R.string.google_client_id)).build();
        GetCredentialRequest request=new GetCredentialRequest.Builder().addCredentialOption(option).build();
        CredentialManager.create(this).getCredentialAsync(this,request,null,getMainExecutor(),
            new CredentialManagerCallback<GetCredentialResponse,GetCredentialException>() {
                @Override public void onError(GetCredentialException error) { reply(id,null,"登录已取消或 Google 服务不可用。"); }
                @Override public void onResult(GetCredentialResponse response) {
                    try {
                        Credential raw=response.getCredential();
                        if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(raw.getType())) throw new IllegalArgumentException();
                        GoogleIdTokenCredential user=GoogleIdTokenCredential.createFrom(raw.getData());
                        jobs.execute(() -> {
                            try {
                                GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier.Builder(
                                    new NetHttpTransport(), GsonFactory.getDefaultInstance())
                                    .setAudience(Collections.singletonList(getString(R.string.google_client_id))).build();
                                GoogleIdToken token = verifier.verify(user.getIdToken());
                                if (token == null || !Boolean.TRUE.equals(token.getPayload().getEmailVerified())) throw new IllegalArgumentException();
                                GoogleIdToken.Payload info = token.getPayload();
                                JSONObject profile = new JSONObject().put("id",info.getSubject()).put("email",info.getEmail())
                                    .put("name",user.getDisplayName()==null ? info.getEmail() : user.getDisplayName());
                                reply(id,profile,null);
                            } catch(Exception e) { reply(id,null,"Google 身份验证失败，请检查网络和登录配置。"); }
                        });
                    } catch(Exception e) { reply(id,null,"无法确认 Google 身份。"); }
                }
            });
    }
    @Override public void onDestroy() {
        if(voice!=null){voice.stop();voice.shutdown();}
        jobs.execute(()->{ if(database!=null) database.close(); });
        jobs.shutdown();web.destroy();super.onDestroy();
    }
}
