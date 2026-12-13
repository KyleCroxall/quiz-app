package com.christmasquiz.tv.core;

import org.json.JSONObject;

/** App-level features (version and self-update) provided by the Android side. */
public interface AppHooks {
    /** Version, update availability, download progress, last error. */
    JSONObject appStatus();

    /** Look for a newer version in the background. */
    void checkForUpdate();

    /** Download and install the newer version found by checkForUpdate. */
    void installUpdate();
}
