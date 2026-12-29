package com.nyyon.phoneline;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.os.Bundle;
import android.view.Gravity;
import android.view.TextureView;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// "Scan the code": the camera, looking for the square code on AI Rep's Setup page. It closes by itself the moment
// it reads a line code and hands it to Main. Any other square code is ignored.
// ponytail: the old camera API, because it hands over plain frames in a few lines. Move to camera2 when a phone drops it.
@SuppressWarnings("deprecation")
public class Scan extends Activity implements TextureView.SurfaceTextureListener, Camera.PreviewCallback {
    private final ExecutorService eye = Executors.newSingleThreadExecutor();
    private TextureView view;
    private Camera camera;
    private int width, height;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        view = new TextureView(this);
        view.setSurfaceTextureListener(this);
        root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER));
        float dp = getResources().getDisplayMetrics().density;
        TextView hint = new TextView(this);
        hint.setText("Point this phone at the square code on your computer.\nTap here to go back.");
        hint.setTextColor(Color.WHITE);
        hint.setTextSize(16);
        hint.setGravity(Gravity.CENTER);
        hint.setBackgroundColor(0xB30A0A0A);
        hint.setPadding((int) (24 * dp), (int) (22 * dp), (int) (24 * dp), (int) (56 * dp));
        hint.setOnClickListener(v -> finish());
        root.addView(hint, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM));
        setContentView(root);
        // the app gives itself the camera when it starts the line; a phone where that did not happen asks here
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] { Manifest.permission.CAMERA }, 1);
    }

    @Override public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) stop("The app may not use the camera. Allow it, or paste the code instead.");
        else if (view.isAvailable()) open(view.getSurfaceTexture());
    }

    @Override protected void onResume() {
        super.onResume();
        if (view.isAvailable()) open(view.getSurfaceTexture());
    }

    @Override protected void onPause() {
        super.onPause();
        if (camera != null) {
            camera.setPreviewCallback(null);
            camera.release();
            camera = null;
        }
    }

    void open(SurfaceTexture surface) {
        if (camera != null || checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) return;
        try {
            Camera.CameraInfo info = new Camera.CameraInfo();
            Camera.getCameraInfo(0, info); // 0 is the camera on the back
            camera = Camera.open(0);
            Camera.Parameters p = camera.getParameters();
            Camera.Size best = null; // close to 1280 by 720: enough dots for the code, quick to read
            for (Camera.Size s : p.getSupportedPreviewSizes())
                if (best == null || Math.abs(s.width * s.height - 1280 * 720) < Math.abs(best.width * best.height - 1280 * 720)) best = s;
            width = best.width;
            height = best.height;
            p.setPreviewSize(width, height);
            if (p.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            camera.setParameters(p);
            camera.setDisplayOrientation(info.orientation); // the screen is held upright
            // the picture is as wide as the screen and keeps its shape
            int w = view.getWidth();
            view.setLayoutParams(new FrameLayout.LayoutParams(w, w * width / height, Gravity.CENTER));
            camera.setPreviewTexture(surface);
            camera.setOneShotPreviewCallback(this);
            camera.startPreview();
        } catch (Exception e) {
            stop("The camera did not open. Paste the code instead.");
        }
    }

    // one frame at a time: the next one is asked for when this one held no code
    @Override public void onPreviewFrame(byte[] frame, Camera from) {
        eye.execute(() -> {
            String text = Code.read(frame, width, height);
            if (text != null && Code.parse(text) != null) {
                runOnUiThread(() -> {
                    view.performHapticFeedback(android.view.HapticFeedbackConstants.CONFIRM); // a tick in the hand: it was read
                    setResult(RESULT_OK, new Intent().putExtra("code", text));
                    finish();
                });
                return;
            }
            runOnUiThread(() -> {
                if (camera != null) camera.setOneShotPreviewCallback(this);
            });
        });
    }

    void stop(String problem) {
        setResult(RESULT_CANCELED, new Intent().putExtra("problem", problem));
        finish();
    }

    @Override public void onSurfaceTextureAvailable(SurfaceTexture surface, int w, int h) {
        open(surface);
    }

    @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture surface) {
        return true;
    }

    @Override public void onSurfaceTextureSizeChanged(SurfaceTexture surface, int w, int h) {}

    @Override public void onSurfaceTextureUpdated(SurfaceTexture surface) {}
}
