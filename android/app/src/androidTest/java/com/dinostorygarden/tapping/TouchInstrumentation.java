package com.dinostorygarden.tapping;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Separate test APK: real Android multi-pointer injection against the release app. */
public final class TouchInstrumentation extends Instrumentation {
    private Bundle options;
    private Activity activity;
    private WebView web;
    private final JSONArray checks = new JSONArray();
    private final JSONObject report = new JSONObject();
    private long gestureStart;
    private float cx, cy;

    @Override public void onCreate(Bundle arguments) { super.onCreate(arguments); options = arguments; start(); }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            Intent launch = getTargetContext().getPackageManager().getLaunchIntentForPackage(getTargetContext().getPackageName());
            if (launch == null) throw new AssertionError("No launcher activity");
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity = startActivitySync(launch);
            runOnMainSync(() -> web = findWeb(activity.getWindow().getDecorView()));
            if (web == null) throw new AssertionError("No game WebView");
            waitFor("window.DINO_ANDROID&&DINO_ANDROID.ready()", 30000);
            JSONObject saved = obj("({version:" + getTargetContext().getPackageManager().getPackageInfo(getTargetContext().getPackageName(),0).versionCode
                    + ",save:JSON.parse(localStorage.getItem('dino-story-garden-v1')||'null')"
                    + ",preferences:['dino-controller-v1','dino-bindings','dino-volume'].map(k=>localStorage.getItem(k))})");
            report.put("installedBeforeTest", saved);
            if ("capture".equals(options.getString("mode"))) {
                report.put("pass", true);
                result.putString("stream", "\nNATIVE_RESULT=" + report + "\n");
                finish(Activity.RESULT_OK, result); return;
            }
            boolean[] zoom = new boolean[2];
            runOnMainSync(() -> { zoom[0]=web.getSettings().supportZoom(); zoom[1]=web.getSettings().getBuiltInZoomControls(); });
            check("native zoom disabled", !zoom[0] && !zoom[1], "supportZoom="+zoom[0]+", builtIn="+zoom[1]);
            String expectedHits=options.getString("expectedHits");
            if (expectedHits != null) {
                JSONObject save=saved.optJSONObject("save");
                JSONObject round=save==null ? null : save.optJSONObject("round");
                int hits=round==null?0:round.optJSONArray("hits").length();
                check("upgrade preserves partial score", hits==Integer.parseInt(expectedHits), "savedHits="+hits);
            }
            runOnMainSync(() -> web.loadUrl("https://appassets.androidplatform.net/assets/game/index.html?android=1&test=1"));
            waitFor("window.__DINO_TEST&&DINO_ANDROID.ready()", 30000);
            eval("__DINO_TEST.startLevel(1);window.__nativeShots=0;window.__nativeErrors=[];window.addEventListener('error',e=>__nativeErrors.push(e.message));const r=__DINO_TEST.round(),f=r.fire.bind(r);r.fire=function(){const yes=f();if(yes)__nativeShots++;return yes};true");
            locate("launchButton");
            check("six game sprite atlases decoded", state().getJSONArray("images").length() == 6,
                    eval("__DINO_TEST.getState().images"));
            JSONObject before=metrics();

            gestureStart=SystemClock.uptimeMillis();
            fingers(MotionEvent.ACTION_DOWN, new float[][]{{cx-30,cy}});
            waitFor("__nativeShots===1", 5000);
            waitFor("!__DINO_TEST.getState().flight",5000);
            SystemClock.sleep(300);
            int held=shots(); SystemClock.sleep(1000);
            check("resting finger does not repeat", shots()==held, "shots="+shots());

            fingers(MotionEvent.ACTION_POINTER_DOWN|(1<<MotionEvent.ACTION_POINTER_INDEX_SHIFT),new float[][]{{cx-30,cy},{cx+30,cy}});
            waitFor("__nativeShots===2",5000);
            check("second finger launches while first rests",shots()==2,"acceptedShots="+shots());
            waitFor("!__DINO_TEST.getState().flight",5000); SystemClock.sleep(300);
            fingers(MotionEvent.ACTION_POINTER_DOWN|(2<<MotionEvent.ACTION_POINTER_INDEX_SHIFT),new float[][]{{cx-30,cy},{cx+30,cy},{cx,cy-25}});
            waitFor("__nativeShots===3",5000);
            check("third finger launches while two rest",shots()==3,"acceptedShots="+shots());
            fingers(MotionEvent.ACTION_POINTER_UP|(2<<MotionEvent.ACTION_POINTER_INDEX_SHIFT),new float[][]{{cx-30,cy},{cx+30,cy},{cx,cy-25}});
            for(int i=1;i<=12;i++) {
                float spread=30+i*15;
                fingers(MotionEvent.ACTION_MOVE,new float[][]{{cx-spread,cy-i*5},{cx+spread,cy-i*5}});
                SystemClock.sleep(30);
            }
            for(int i=12;i>=0;i--) {
                float spread=30+i*15;
                fingers(MotionEvent.ACTION_MOVE,new float[][]{{cx-spread,cy-i*5},{cx+spread,cy-i*5}});
                SystemClock.sleep(30);
            }
            fingers(MotionEvent.ACTION_POINTER_UP|(1<<MotionEvent.ACTION_POINTER_INDEX_SHIFT),new float[][]{{cx-30,cy},{cx+30,cy}});
            fingers(MotionEvent.ACTION_UP,new float[][]{{cx-30,cy}});
            SystemClock.sleep(500);
            JSONObject after=metrics();
            check("pinch cannot change viewport scale",Math.abs(before.getDouble("scale")-after.getDouble("scale"))<.001,after.toString());
            check("pinch cannot resize or scroll game",before.getInt("width")==after.getInt("width")&&after.getInt("x")==0&&after.getInt("y")==0,after.toString());
            check("finger movement cannot launch extra leaves",shots()==3,"acceptedShots="+shots());
            tap();SystemClock.sleep(80);tap();SystemClock.sleep(350);
            check("double tap cannot zoom",Math.abs(before.getDouble("scale")-metrics().getDouble("scale"))<.001,metrics().toString());

            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            waitFor("__DINO_TEST.getState().state==='pause'",5000);
            double paused=state().getDouble("rotation");SystemClock.sleep(700);
            check("Back pauses rotation",Math.abs(paused-state().getDouble("rotation"))<.00001,"rotation="+paused);
            sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
            waitFor("__DINO_TEST.getState().state==='play'",5000);
            moving("Back resumes rotation");

            key(KeyEvent.KEYCODE_HOME);SystemClock.sleep(1000);
            getTargetContext().startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_REORDER_TO_FRONT));
            waitFor("__DINO_TEST.getState().state==='pause'",7000);
            locate("resumeButton");tap();
            waitFor("__DINO_TEST.getState().state==='play'",5000);
            moving("Home and Continue resume rotation");
            checkControllerAndPicnic();
            check("no uncaught JavaScript exceptions",obj("({errors:__nativeErrors})").getJSONArray("errors").length()==0,eval("__nativeErrors"));
            report.put("viewportBefore",before);report.put("viewportAfter",after);report.put("finalState",state());
            report.put("checks",checks);report.put("pass",true);
            result.putString("stream","\nNATIVE_RESULT="+report+"\n");
            finish(Activity.RESULT_OK,result);
        } catch(Throwable error) {
            try {report.put("pass",false);report.put("error",error.toString());report.put("checks",checks);}catch(Exception ignored){}
            result.putString("stream","\nNATIVE_RESULT="+report+"\n");
            finish(Activity.RESULT_CANCELED,result);
        }
    }
    // These synthetic snapshots exercise the same JS endpoint as InputManager.
    // Taps and back presses are Android events. This is not Xbox hardware QA.
    private void checkControllerAndPicnic() throws Exception {
        final String pad = "DinoController.sync([[42,true]])";
        final String hidden = "document.body.classList.contains('dino-no-launch')";
        final String visible = "!document.getElementById('touchControlsToggle').hidden";
        final String toggle = "touchControlsToggle";
        eval(pad);
        waitFor(visible + "&&" + hidden, 5000);
        check("simulated Xbox minimizes launch controls", "true".equals(eval(hidden)), "Simulated connection");
        locate(toggle); tap();
        waitFor("!" + hidden, 5000);
        eval(pad);
        check("repeated detection respects Show", "false".equals(eval(hidden)), "Simulated repeated detection");
        sendKeyDownUpSync(KeyEvent.KEYCODE_T);
        waitFor(hidden, 5000);
        eval("DinoController.sync([])");
        waitFor("!" + hidden + "&&! (" + visible + ")", 5000);
        check("disconnect restores launch controls", "true".equals(eval("document.getElementById('launchButton').offsetWidth>0")), "Simulated disconnect");
        eval(pad);
        waitFor(visible + "&&" + hidden, 5000);
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        waitFor("__DINO_TEST.getState().state==='pause' && !(" + visible + ")", 5000);
        locate("endButton"); tap();
        waitFor("__DINO_TEST.getState().state==='goodbye'", 5000);
        locate("goodbyeHome"); tap();
        waitFor("__DINO_TEST.getState().state==='home'", 5000);
        String gardenSave = eval("localStorage.getItem('dino-story-garden-v1')");
        locate("picnicButton"); tap();
        waitFor("DinoPicnic.isActive()&&!DinoPicnic.isPaused()&&" + visible, 5000);
        check("Picnic opens with control toggle", "true".equals(eval(
                "document.getElementById('touchControlsToggle').offsetWidth>0")), "Simulated Xbox present");
        check("Picnic minimizes feeding button", "true".equals(eval("document.getElementById('picnicFeed').hidden")),
                "Simulated Xbox present");
        locate(toggle); tap();
        waitFor("document.getElementById('touchControlsToggle').textContent==='Hide Touch Controls' && !document.getElementById('picnicFeed').hidden", 5000);
        // Move using the native adapter endpoint. The manual touch choice must
        // survive a switch of active input method within the same session.
        SystemClock.sleep(250);
        eval("DinoController.move(42,[0.9,0,0,0,0,0,0,0])");
        waitFor("DinoPicnic.snapshot().cart>650", 5000);
        eval("DinoController.move(42,[0,0,0,0,0,0,0,0])");
        check("Picnic keeps Show after stick movement", "true".equals(eval(
                "!document.getElementById('picnicFeed').hidden")), "Simulated controller axes");
        locate("picnicFeed"); tap();
        waitFor("DinoPicnic.snapshot().shots>0||DinoPicnic.snapshot().fed>0", 5000);
        waitFor("DinoPicnic.snapshot().fed>0", 5000);
        check("Picnic feeds by touch", Integer.parseInt(eval("DinoPicnic.snapshot().fed")) > 0,
                "Android input event fed at least one dinosaur");
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        waitFor("DinoPicnic.isPaused()&&! (" + visible + ")", 5000);
        check("Back pauses Picnic", "true".equals(eval("DinoPicnic.isPaused()")), "Native Back");
        eval("DinoController.sync([])");
        locate("picnicHome"); tap();
        waitFor("!DinoPicnic.isActive()&&DINO_ANDROID.getState()==='home'",5000);
        check("Picnic preserves Garden progress", gardenSave.equals(
                eval("localStorage.getItem('dino-story-garden-v1')")), "Separate modes");
    }

    private WebView findWeb(View view) {
        if(view instanceof WebView)return(WebView)view;
        if(view instanceof ViewGroup){ViewGroup group=(ViewGroup)view;for(int i=0;i<group.getChildCount();i++){WebView found=findWeb(group.getChildAt(i));if(found!=null)return found;}}
        return null;
    }
    private String eval(String script)throws Exception {
        CountDownLatch latch=new CountDownLatch(1);AtomicReference<String> value=new AtomicReference<>();
        runOnMainSync(()->web.evaluateJavascript(script,v->{value.set(v);latch.countDown();}));
        if(!latch.await(10,TimeUnit.SECONDS))throw new AssertionError("WebView evaluation timed out");
        return value.get();
    }
    private JSONObject obj(String script)throws Exception{return new JSONObject(eval(script));}
    private JSONObject state()throws Exception{return obj("__DINO_TEST.getState()");}
    private int shots()throws Exception{return Integer.parseInt(eval("__nativeShots"));}
    private JSONObject metrics()throws Exception{return obj("({scale:visualViewport.scale,width:innerWidth,height:innerHeight,x:scrollX,y:scrollY})");}
    private void check(String name,boolean yes,String details)throws Exception{
        checks.put(new JSONObject().put("name",name).put("pass",yes).put("details",details));
        Bundle update=new Bundle();update.putString("stream",name+": "+(yes?"PASS":"FAIL")+"\n");sendStatus(0,update);
        if(!yes)throw new AssertionError(name+": "+details);
    }
    private void waitFor(String expression,long timeout)throws Exception{
        long end=SystemClock.uptimeMillis()+timeout;
        while(SystemClock.uptimeMillis()<end){if("true".equals(eval("Boolean("+expression+")")))return;SystemClock.sleep(50);}
        throw new AssertionError("Timed out: "+expression);
    }
    private void locate(String id)throws Exception{
        JSONObject p=obj("(()=>{let r=document.getElementById('"+id+"').getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,w:innerWidth}})()");
        runOnMainSync(()->{int[] origin=new int[2];web.getLocationOnScreen(origin);float scale=web.getWidth()/(float)p.optDouble("w");cx=origin[0]+(float)p.optDouble("x")*scale;cy=origin[1]+(float)p.optDouble("y")*scale;});
    }
    private void fingers(int action,float[][] points){
        MotionEvent.PointerProperties[] props=new MotionEvent.PointerProperties[points.length];
        MotionEvent.PointerCoords[] coords=new MotionEvent.PointerCoords[points.length];
        for(int i=0;i<points.length;i++){props[i]=new MotionEvent.PointerProperties();props[i].id=i;props[i].toolType=MotionEvent.TOOL_TYPE_FINGER;coords[i]=new MotionEvent.PointerCoords();coords[i].x=points[i][0];coords[i].y=points[i][1];coords[i].pressure=1;coords[i].size=1;}
        MotionEvent e=MotionEvent.obtain(gestureStart,SystemClock.uptimeMillis(),action,points.length,props,coords,0,0,1,1,0,0,InputDevice.SOURCE_TOUCHSCREEN,0);
        if(!getUiAutomation().injectInputEvent(e,true))throw new AssertionError("Android touch injection failed");e.recycle();
    }
    private void tap(){gestureStart=SystemClock.uptimeMillis();fingers(MotionEvent.ACTION_DOWN,new float[][]{{cx,cy}});SystemClock.sleep(35);fingers(MotionEvent.ACTION_UP,new float[][]{{cx,cy}});}
    private void key(int code){long t=SystemClock.uptimeMillis();getUiAutomation().injectInputEvent(new KeyEvent(t,t,KeyEvent.ACTION_DOWN,code,0),true);getUiAutomation().injectInputEvent(new KeyEvent(t,SystemClock.uptimeMillis(),KeyEvent.ACTION_UP,code,0),true);}
    private void moving(String label)throws Exception{double initial=state().getDouble("rotation");SystemClock.sleep(700);check(label,Math.abs(initial-state().getDouble("rotation"))>.01,state().toString());}
}
