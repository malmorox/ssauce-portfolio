// @ts-check
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { defineConfig, fontProviders } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// ---------------------------------------------------------------------------
// Única tipografía del sitio: Open Sauce Sans (paquete @fontsource/open-sauce-sans),
// autoalojada en build con todos sus pesos y cursivas.
//
// Ojo: Fontsource 5.3.0 publica algunos .woff2 corruptos (son Type 1 de
// PostScript con extensión .woff2: 400, 400 cursiva, 600 cursiva y 900 cursiva).
// Por eso elegimos el formato de cada peso comprobando la cabecera del fichero:
// .woff2 si es válido y, si no, el .woff (que sí lo es). Cuando lo arreglen
// en origen, se usará .woff2 en todos sin tocar nada.
// ---------------------------------------------------------------------------
const require = createRequire(import.meta.url);
const FONT_PKG = '@fontsource/open-sauce-sans/files/open-sauce-sans-latin';

const isValidWoff2 = (/** @type {string} */ file) => {
  try {
    return readFileSync(require.resolve(file)).subarray(0, 4).toString('latin1') === 'wOF2';
  } catch {
    return false;
  }
};

const openSauceVariants = [300, 400, 500, 600, 700, 800, 900].flatMap((weight) =>
  /** @type {const} */ (['normal', 'italic']).map((style) => {
    const base = `${FONT_PKG}-${weight}-${style}`;
    const file = isValidWoff2(`${base}.woff2`) ? `${base}.woff2` : `${base}.woff`;
    return { weight, style, src: /** @type {[string]} */ ([file]) };
  }),
);

// https://astro.build/config
export default defineConfig({
  integrations: [react()],

  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Open Sauce Sans',
      cssVariable: '--font-open-sauce',
      fallbacks: ['sans-serif'],
      options: { variants: /** @type {any} */ (openSauceVariants) },
    },
  ],

  vite: {
    plugins: [tailwindcss()],
  },
});
