# Changelog

All notable changes to PinkGiraffe are recorded here.
Versioning follows [Semantic Versioning](https://semver.org/): MAJOR.MINOR.PATCH.

## [0.3.1] - 2026-06-15

### Fixed
- Local and non-web URLs are no longer misclassified as third-party leaks.
  `getRegisteredDomain` now returns `null` for:
  - non-web schemes: `data:`, `blob:`, `file:`, `chrome:`, `chrome-extension:`, `about:`
  - loopback hosts: `localhost`, `127.0.0.1`, `::1`
- Added tests covering all of the above to lock in the "ignore non-web/local
  traffic" behavior and prevent false positives.

## [0.3.0] - 2026-06-01

### Added
- Pure traffic logic split into `extension/traffic.js` with a Node test suite.
- O(1)-per-request capture in the background service worker (Map/Set based).
- Clean top-right panel with collapse toggle and cookie/auth/URL-data badges.
- Per-tab data isolation and cleanup on tab close.

## [0.2.0] - 2026-06-01

### Added
- Background service worker using `chrome.webRequest` to capture outbound
  request data (URL params, cookies) that content scripts can't see.

## [0.1.0] - 2026-06-01

### Added
- Initial Chrome extension (Manifest V3) detecting third-party traffic via the
  Performance API in a content script.
