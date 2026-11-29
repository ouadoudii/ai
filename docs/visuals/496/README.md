# Arabic Today and navigation: desktop workspace

Baseline: [production baseline e3cd384](https://github.com/ouadoudii/ai/commit/e3cd3843e416a617f0d04afc76aa5efbd134c8ad). The comparison uses the same fixed local time, local-only synthetic guest entry, check-in and heart-note seed. No live or user data is shown. Both builds were captured in Chromium from the same viewport and device configuration.

| Screen | 1440×900 before | 1440×900 after | 390×844 before and after |
|---|---|---|---|
| Today, empty | [Before](before/desktop-empty.jpg) | [After](after/desktop-empty.jpg) | [Mobile](mobile/mobile-empty.jpg) |
| Today, completed morning check-in | [Before](before/desktop-populated.jpg) | [After](after/desktop-populated.jpg) | [Mobile, scrolled to check-in](mobile/mobile-populated.jpg) |
| Journal navigation, empty | [Before](before/desktop-empty-navigation.jpg) | [After](after/desktop-empty-navigation.jpg) | [Mobile](mobile/mobile-empty-navigation.jpg) |
| Journal navigation, with a saved meal | [Before](before/desktop-populated-navigation.jpg) | [After](after/desktop-populated-navigation.jpg) | [Mobile](mobile/mobile-populated-navigation.jpg) |

The mobile pairs were captured separately and matched byte for byte, so only one file per pair is stored. On desktop at this size, the voice action starts around y=182 instead of y=372, and the check-ins are available in the first viewport. The same navigation buttons are presented in the right rail at 1200 px and up; the tablet and phone navigation is retained.
