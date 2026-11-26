package com.paytrack.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ThemeBridgePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
