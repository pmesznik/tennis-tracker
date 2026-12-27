package pl.atz.tenistracker;

import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(UpdaterPlugin.class);
    registerPlugin(CloudBackupPlugin.class);
    super.onCreate(savedInstanceState);
    getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
      @Override
      public void handleOnBackPressed() {
        getBridge().getWebView().evaluateJavascript(
            "(function(){try{return window.appBack?window.appBack()===true:false}catch(e){return false}})()",
            v -> {
              // Bez wyłączania tej obsługi: aplikacja zostaje w tle, a po powrocie "wstecz" musi dalej działać.
              if (!"true".equals(v)) moveTaskToBack(true);
            });
      }
    });
  }
}
