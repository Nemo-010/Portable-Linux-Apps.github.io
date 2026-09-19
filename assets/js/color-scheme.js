/*!
 * Portable Linux Apps - Material You colour scheme.
 *
 * Builds a light and a dark palette from one seed colour using the vendored Material
 * Color Utilities (assets/js/material-color-utilities.js), then writes both the
 * `--mdui-color-*` roles and the site's own `--color-*` tokens. The seed is stored in
 * localStorage so the choice survives reloads. No MDUI components are involved.
 *
 * Must be loaded from <head> after the stylesheets: the generated style element is
 * appended to <head>, and it has to come after style.css to win the cascade.
 */
(function () {
  'use strict';

  var MCU = window.MaterialColorUtilities;
  if (!MCU || !MCU.Scheme || !MCU.CorePalette || !MCU.argbFromHex) {
    return;
  }

  var STORAGE_KEY = 'pla-color-seed';
  var DEFAULT_SEED = '#58a6ff';

  // Material's dark surfaces sit around tone 6-24, which still reads as dark grey.
  // Scale them down so dark mode is properly dark; the hue still comes from the seed.
  var DARKEN = {
    'background': 0.4,
    'surface': 0.5,
    'surface-dim': 0.45,
    'surface-bright': 0.75,
    'surface-variant': 0.6,
    'surface-container-lowest': 0.4,
    'surface-container-low': 0.5,
    'surface-container': 0.55,
    'surface-container-high': 0.6,
    'surface-container-highest': 0.65
  };

  function kebab(name) {
    return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  }

  function channels(argb) {
    return [
      MCU.redFromArgb(argb),
      MCU.greenFromArgb(argb),
      MCU.blueFromArgb(argb)
    ];
  }

  function scale(rgb, factor) {
    return rgb.map(function (value) {
      return Math.max(0, Math.min(255, Math.round(value * factor)));
    });
  }

  function mix(a, b, amount) {
    return a.map(function (value, index) {
      return Math.round(value + (b[index] - value) * amount);
    });
  }

  function buildPalette(seed) {
    var source = MCU.argbFromHex(seed);
    var light = MCU.Scheme.light(source).toJSON();
    var dark = MCU.Scheme.dark(source).toJSON();

    // The legacy Scheme class predates the surface container roles, so fill them in
    // from the neutral palette, exactly as MDUI does.
    var n1 = MCU.CorePalette.of(source).n1;
    light.surfaceDim = n1.tone(87);
    light.surfaceBright = n1.tone(98);
    light.surfaceContainerLowest = n1.tone(100);
    light.surfaceContainerLow = n1.tone(96);
    light.surfaceContainer = n1.tone(94);
    light.surfaceContainerHigh = n1.tone(92);
    light.surfaceContainerHighest = n1.tone(90);
    light.surfaceTintColor = light.primary;
    dark.surfaceDim = n1.tone(6);
    dark.surfaceBright = n1.tone(24);
    dark.surfaceContainerLowest = n1.tone(4);
    dark.surfaceContainerLow = n1.tone(10);
    dark.surfaceContainer = n1.tone(12);
    dark.surfaceContainerHigh = n1.tone(17);
    dark.surfaceContainerHighest = n1.tone(22);
    dark.surfaceTintColor = dark.primary;

    function toRoles(scheme, darken) {
      var roles = {};
      Object.keys(scheme).forEach(function (key) {
        var name = kebab(key);
        var rgb = channels(scheme[key]);
        if (darken && DARKEN[name]) {
          rgb = scale(rgb, DARKEN[name]);
        }
        roles[name] = rgb;
      });
      // Not a Material role, but the site styles link hover/active as solid colours.
      var onBackground = roles['on-background'] || roles['on-surface'];
      roles['primary-hover'] = mix(roles.primary, onBackground, 0.2);
      roles['primary-active'] = mix(roles.primary, onBackground, 0.38);
      return roles;
    }

    return { light: toRoles(light, false), dark: toRoles(dark, true) };
  }

  function rgb(color) {
    return 'rgb(' + color[0] + ', ' + color[1] + ', ' + color[2] + ')';
  }

  function rgba(color, alpha) {
    return 'rgba(' + color[0] + ', ' + color[1] + ', ' + color[2] + ', ' + alpha + ')';
  }

  // Map the Material roles onto the tokens style.css already uses, so the whole site
  // recolours without its components having to change.
  function siteTokens(palette, mode) {
    return {
      '--color-bg': rgb(palette.background),
      '--color-surface': rgb(palette['surface-container']),
      '--color-surface-hover': rgb(palette['surface-container-high']),
      '--color-surface-active': rgb(palette['surface-container-highest']),
      '--color-text': rgb(palette['on-background'] || palette['on-surface']),
      '--color-text-muted': rgb(palette['on-surface-variant']),
      '--color-accent': rgb(palette.primary),
      '--color-accent-dim': rgba(palette.primary, 0.19),
      '--color-accent-hover': rgb(palette['primary-hover']),
      '--color-accent-active': rgb(palette['primary-active']),
      '--color-accent-text': rgb(palette['on-primary']),
      '--color-accent-subtle': rgba(palette.primary, 0.12),
      '--color-accent-border': rgba(palette.primary, 0.3),
      '--color-accent-divider': mode === 'dark' ? 'rgba(0, 0, 0, 0.2)' : 'rgba(255, 255, 255, 0.25)',
      '--color-focus-ring': rgba(palette.primary, mode === 'dark' ? 0.35 : 0.25),
      '--color-border': rgb(palette['outline-variant']),
      '--color-border-subtle': rgba(palette['on-surface'], 0.1),
      '--color-border-strong': rgb(palette.outline),
      '--color-hero-bg': rgb(palette['surface-container-low']),
      '--color-hero-text': rgb(palette['on-surface']),
      '--color-hero-muted': rgb(palette['on-surface-variant']),
      '--color-footer-bg': rgb(palette['surface-container-low']),
      '--color-footer-text': rgb(palette['on-surface-variant'])
    };
  }

  function block(palette, mode) {
    var lines = [];
    Object.keys(palette).forEach(function (name) {
      lines.push('  --mdui-color-' + name + ': ' + palette[name].join(', ') + ';');
    });
    var tokens = siteTokens(palette, mode);
    Object.keys(tokens).forEach(function (name) {
      lines.push('  ' + name + ': ' + tokens[name] + ';');
    });
    return lines.join('\n');
  }

  function applySeed(seed) {
    var palette = buildPalette(seed);
    // style.css is dark by default and switches to light under the OS setting, so
    // mirror that: dark in :root, light inside the media query.
    var css = ':root {\n' + block(palette.dark, 'dark') + '\n}\n' +
      '@media (prefers-color-scheme: light) {\n:root {\n' + block(palette.light, 'light') + '\n}\n}';

    var style = document.getElementById('pla-color-scheme');
    if (!style) {
      style = document.createElement('style');
      style.id = 'pla-color-scheme';
      (document.head || document.documentElement).appendChild(style);
    }
    style.textContent = css;

    try { localStorage.setItem(STORAGE_KEY, seed); } catch (e) {}

    var picker = document.getElementById('color-picker');
    if (picker && picker.value !== seed) {
      picker.value = seed;
    }
  }

  function storedSeed() {
    var seed = DEFAULT_SEED;
    try { seed = localStorage.getItem(STORAGE_KEY) || DEFAULT_SEED; } catch (e) {}
    return /^#[0-9a-fA-F]{6}$/.test(seed) ? seed : DEFAULT_SEED;
  }

  // Runs while <head> is still being parsed, so the page never flashes the old palette.
  applySeed(storedSeed());

  function wirePicker() {
    var picker = document.getElementById('color-picker');
    if (!picker) {
      return;
    }
    picker.value = storedSeed();
    // 'input' fires continuously while the native picker is dragged.
    picker.addEventListener('input', function (event) {
      applySeed(event.target.value);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wirePicker);
  } else {
    wirePicker();
  }
})();
