package com.dinostorygarden.tapping;

import android.hardware.input.InputManager;
import android.os.Handler;
import android.util.SparseArray;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.WebView;
import java.util.Arrays;
import java.util.Locale;

/**
 * One-way controller input for WebViews that do not expose the Gamepad API.
 * Only local device numbers, Xbox flags and numeric controls enter JavaScript.
 * No JavascriptInterface, Bluetooth permission, device descriptor or user name.
 * All callbacks run on the UI thread.
 */
final class GardenGamepads implements InputManager.InputDeviceListener {
    private final WebView web;
    private final InputManager manager;
    private final SparseArray<Pad> pads = new SparseArray<>();
    private boolean active;
    private boolean frameQueued;
    private final Runnable frame = this::flushMotion;

    private static final class Pad {
        final boolean xbox;
        final float[] values = new float[8];
        boolean dirty;

        Pad(InputDevice device) {
            String name = device.getName().toLowerCase(Locale.ROOT);
            xbox = device.getVendorId() == 0x045e || name.contains("xbox")
                    || name.contains("x-box") || name.contains("xinput");
        }

        void clear() {
            Arrays.fill(values, 0);
            dirty = false;
        }
    }

    GardenGamepads(WebView web, InputManager manager, Handler handler) {
        this.web = web;
        this.manager = manager;
        manager.registerInputDeviceListener(this, handler);
    }

    void destroy() {
        suspend();
        manager.unregisterInputDeviceListener(this);
        pads.clear();
    }

    // Keep the listener registered during pause to observe removals. Never
    // deliver held input across a background/foreground or window focus gap.
    void suspend() {
        active = false;
        web.removeCallbacks(frame);
        frameQueued = false;
        for (int i = 0; i < pads.size(); i++) pads.valueAt(i).clear();
        send("clear()");
    }

    void resume() {
        active = true;
        sync();
    }

    private static boolean isPad(InputDevice device) {
        return device != null && !device.isVirtual()
                && (device.supportsSource(InputDevice.SOURCE_GAMEPAD)
                || device.supportsSource(InputDevice.SOURCE_JOYSTICK));
    }

    private void sync() {
        if (!active) return;
        SparseArray<Pad> current = new SparseArray<>();
        StringBuilder list = new StringBuilder("sync([");
        for (int id : manager.getInputDeviceIds()) {
            InputDevice device = manager.getInputDevice(id);
            if (!isPad(device)) continue;
            Pad p = new Pad(device);
            Pad prev = pads.get(id);
            if (prev != null && prev.xbox == p.xbox) p = prev;
            if (current.size() > 0) list.append(',');
            list.append('[').append(id).append(',').append(p.xbox).append(']');
            current.put(id, p);
        }
        pads.clear();
        for (int i = 0; i < current.size(); i++) pads.put(current.keyAt(i), current.valueAt(i));
        send(list.append("])").toString());
    }

    @Override public void onInputDeviceAdded(int id) { sync(); }
    @Override public void onInputDeviceRemoved(int id) { pads.remove(id); sync(); }
    @Override public void onInputDeviceChanged(int id) { sync(); }

    private void send(String call) {
        web.evaluateJavascript("window.DinoController&&window.DinoController." + call, null);
    }

    private static int standardButton(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_BUTTON_A: return 0;
            case KeyEvent.KEYCODE_BUTTON_B: return 1;
            case KeyEvent.KEYCODE_BUTTON_X: return 2;
            case KeyEvent.KEYCODE_BUTTON_Y: return 3;
            case KeyEvent.KEYCODE_BUTTON_L1: return 4;
            case KeyEvent.KEYCODE_BUTTON_R1: return 5;
            case KeyEvent.KEYCODE_BUTTON_L2: return 6;
            case KeyEvent.KEYCODE_BUTTON_R2: return 7;
            case KeyEvent.KEYCODE_BUTTON_SELECT: return 8;
            case KeyEvent.KEYCODE_BUTTON_START: return 9;
            case KeyEvent.KEYCODE_BUTTON_THUMBL: return 10;
            case KeyEvent.KEYCODE_BUTTON_THUMBR: return 11;
            case KeyEvent.KEYCODE_DPAD_UP: return 12;
            case KeyEvent.KEYCODE_DPAD_DOWN: return 13;
            case KeyEvent.KEYCODE_DPAD_LEFT: return 14;
            case KeyEvent.KEYCODE_DPAD_RIGHT: return 15;
            default: return -1;
        }
    }

    boolean key(KeyEvent event) {
        if (!active || pads.get(event.getDeviceId()) == null) return false;
        int button = standardButton(event.getKeyCode());
        if (button < 0) return false;
        int action = event.getAction();
        if (action != KeyEvent.ACTION_DOWN && action != KeyEvent.ACTION_UP) return false;
        if (event.getRepeatCount() == 0 || action == KeyEvent.ACTION_UP) {
            send("key(" + event.getDeviceId() + "," + button + "," + (action == KeyEvent.ACTION_DOWN) + ")");
        }
        return true;
    }

    private static float axis(MotionEvent event, int code) {
        float v = event.getAxisValue(code);
        return Float.isFinite(v) ? Math.max(-1f, Math.min(1f, v)) : 0f;
    }

    boolean motion(MotionEvent event) {
        if (!active || !event.isFromSource(InputDevice.SOURCE_JOYSTICK)
                || event.getAction() != MotionEvent.ACTION_MOVE) return false;
        Pad p = pads.get(event.getDeviceId());
        if (p == null) return false;
        // D-pad and triggers can arrive as analog axes, key events, or both.
        // The JS side combines them so one report cannot cancel the other.
        p.values[0] = axis(event, MotionEvent.AXIS_X);
        p.values[1] = axis(event, MotionEvent.AXIS_Y);
        p.values[2] = axis(event, MotionEvent.AXIS_Z);
        p.values[3] = axis(event, MotionEvent.AXIS_RZ);
        p.values[4] = axis(event, MotionEvent.AXIS_HAT_X);
        p.values[5] = axis(event, MotionEvent.AXIS_HAT_Y);
        p.values[6] = Math.max(axis(event, MotionEvent.AXIS_LTRIGGER), axis(event, MotionEvent.AXIS_BRAKE));
        p.values[7] = Math.max(axis(event, MotionEvent.AXIS_RTRIGGER), axis(event, MotionEvent.AXIS_GAS));
        p.dirty = true;
        if (!frameQueued) {
            frameQueued = true;
            web.postOnAnimation(frame);
        }
        return true;
    }

    // Limit high-frequency stick reports to one message per controller/frame.
    private void flushMotion() {
        frameQueued = false;
        if (!active) return;
        for (int i = 0; i < pads.size(); i++) {
            Pad p = pads.valueAt(i);
            if (p.dirty) {
                p.dirty = false;
                send("move(" + pads.keyAt(i) + "," + Arrays.toString(p.values) + ")");
            }
        }
    }
}
