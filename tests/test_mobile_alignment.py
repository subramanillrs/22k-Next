"""
Unit Test: Mobile Alignment, Unified v48 Design System & No-Orb Navigation
"""
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def test_mobile_alignment():
    app_css = (BASE_DIR / "css/app.css").read_text()
    index_html = (BASE_DIR / "index.html").read_text()
    app_js = (BASE_DIR / "js/app.js").read_text()
    sw_js = (BASE_DIR / "sw.js").read_text()

    print("============================================================")
    print("TESTING v48 LIVE MARKET MOOD ALIGNMENT & DESIGN SYSTEM")
    print("============================================================")

    # 1. Single unified stylesheet (legacy 5 CSS files removed)
    legacy = [
        "css/design-system.css",
        "css/navigation.css",
        "css/bento-grid.css",
        "css/upgrade.css",
        "css/liquid-glass.css",
    ]
    for path in legacy:
        assert not (BASE_DIR / path).exists(), f"Legacy stylesheet should be removed: {path}"
    assert "css/app.css?v=" in index_html
    print("  ✓ [TEST 1] Unified css/app.css active; all 5 legacy stylesheets removed")

    # 2. Shared phone gutter and masthead symmetry
    assert ".masthead-inner" in app_css and 'class="masthead-inner"' in index_html
    assert "--mobile-gutter:" in app_css
    assert "padding-inline: var(--mobile-gutter);" in app_css
    assert "flex-wrap: nowrap;" in app_css and ".masthead-actions" in app_css
    assert "--page-max: 960px;" in app_css
    print("  ✓ [TEST 2] Masthead and viewport share one mobile gutter token and nowrap layout")

    # 3. Live Market Mood palettes & Dark/Light toggle
    for mood in ("mood-up", "mood-flat", "mood-down"):
        assert f"html.{mood}" in app_css, f"Missing CSS palette for {mood}"
    assert 'data-theme="light"' in app_css
    assert "function applyMarketMood" in app_js
    assert "Plus+Jakarta+Sans" in index_html and "Fraunces" not in index_html
    print("  ✓ [TEST 3] Dynamic Up/Flat/Down × Dark/Light palettes and geometric sans typography verified")

    # 4. Removed floating + orb / quick actions sheet & legacy popups
    assert 'id="quickActionsOrb"' not in index_html
    assert 'id="quickActionsSheet"' not in index_html
    assert 'id="dynamicIsland"' not in index_html
    assert "dynamicIsland" not in app_js and "syncDynamicIsland" not in app_js
    assert 'id="chartTooltip"' not in index_html and "chartTipRate" not in app_js
    assert 'id="alarmSheet" role="dialog" aria-modal="true"' in index_html
    assert 'id="settingsSheet" role="dialog" aria-modal="true"' in index_html
    print("  ✓ [TEST 4] Plus orb, dynamic island, and floating popups removed; accessible sheets intact")

    # 5. Balanced 4-tab bar and uniform control/row sizing
    assert ".tab-btn {" in app_css and "flex: 1 1 0;" in app_css and "min-width: 0;" in app_css
    assert ".tab-btn::before {" in app_css and "pointer-events: none;" in app_css
    assert "--control-h: 46px;" in app_css
    assert "height: var(--control-h);" in app_css
    assert "grid-template-columns: repeat(3, minmax(0, 1fr));" in app_css
    assert "grid-template-columns: repeat(2, minmax(0, 1fr));" in app_css
    assert "grid-template-columns: repeat(4, minmax(0, 1fr));" in app_css
    print("  ✓ [TEST 5] Grounded 4-tab dock, 46px unified inputs, and balanced grids verified")

    # 6. Data safety & freshness checks
    assert "|| 14145" not in app_js
    assert "|| 14270" not in app_js
    assert "function isValidGoldRate" in app_js
    assert "Waiting for a verified Chennai 22K benchmark." in app_js
    assert "rate_22k || 14145" not in (BASE_DIR / "js/share-cards.js").read_text()
    assert 'id="marketQuoteTime"' in index_html and 'id="marketDate"' in index_html
    assert 'dataset.appReady === "true"' in index_html
    assert 'boot("navigation", initNavigation)' in app_js
    assert '$("marketQuoteTime").textContent = quoteTimeLabel' in app_js
    print("  ✓ [TEST 6] Verified benchmark guards and bootstrap readiness hooks intact")

    # 7. Service worker cache version matches index.html ?v=<N>
    cache_match = re.search(r'CACHE_NAME = "gold-terminal-v(\d+)"', sw_js)
    assert cache_match, 'sw.js must define CACHE_NAME = "gold-terminal-v<N>"'
    cache_version = cache_match.group(1)
    assert 'request.mode === "navigate"' in sw_js
    assert f"./css/app.css?v={cache_version}" in sw_js
    assert f"./js/share-cards.js?v={cache_version}" in sw_js
    assert f'href="css/app.css?v={cache_version}"' in index_html
    assert f'src="js/app.js?v={cache_version}"' in index_html
    assert f'src="js/share-cards.js?v={cache_version}"' in index_html
    print(f"  ✓ [TEST 7] sw.js gold-terminal-v{cache_version} matches index.html and precaches unified CSS")

    print("============================================================")
    print("ALL MOBILE ALIGNMENT TESTS PASSED 100%! ✓")
    print("============================================================")


if __name__ == "__main__":
    test_mobile_alignment()
