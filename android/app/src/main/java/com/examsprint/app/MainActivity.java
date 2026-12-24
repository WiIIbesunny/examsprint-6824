package com.examsprint.app;

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import com.getcapacitor.BridgeActivity;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyDarkSystemBars();
        getWindow().getDecorView().post(this::applyDarkSystemBars);
        getWindow().getDecorView().postDelayed(this::applyDarkSystemBars, 300L);
    }

    @Override
    public void onResume() {
        super.onResume();
        applyDarkSystemBars();
    }

    private void applyDarkSystemBars() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        int dark = Color.rgb(15, 13, 31);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(dark);
        window.getDecorView().setBackgroundColor(dark);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);
        controller.show(androidx.core.view.WindowInsetsCompat.Type.systemBars());
    }
}
