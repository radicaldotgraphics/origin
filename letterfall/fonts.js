/* Letterfall — the font list.
   Outlines come from Fontsource's static TTFs (opentype.js reads TTF/OTF/WOFF,
   not WOFF2). The picker's labels use a tiny Google Fonts subset of just the
   names, so the full files only load once a font is chosen. */

export const FONTS = [
    { id: 'anton', name: 'Anton', w: 400 },
    { id: 'bebas-neue', name: 'Bebas Neue', w: 400 },
    { id: 'archivo-black', name: 'Archivo Black', w: 400 },
    { id: 'big-shoulders-display', name: 'Big Shoulders Display', w: 900 },
    { id: 'unbounded', name: 'Unbounded', w: 800 },
    { id: 'syne', name: 'Syne', w: 800 },
    { id: 'bricolage-grotesque', name: 'Bricolage Grotesque', w: 800 },
    { id: 'space-grotesk', name: 'Space Grotesk', w: 700 },
    { id: 'inter', name: 'Inter', w: 800 },
    { id: 'rubik-mono-one', name: 'Rubik Mono One', w: 400 },
    { id: 'dela-gothic-one', name: 'Dela Gothic One', w: 400 },
    { id: 'abril-fatface', name: 'Abril Fatface', w: 400 },
    { id: 'dm-serif-display', name: 'DM Serif Display', w: 400 },
    { id: 'playfair-display', name: 'Playfair Display', w: 900 },
    { id: 'fraunces', name: 'Fraunces', w: 900 },
    { id: 'instrument-serif', name: 'Instrument Serif', w: 400 },
    { id: 'shrikhand', name: 'Shrikhand', w: 400 },
    { id: 'caprasimo', name: 'Caprasimo', w: 400 },
];

export const fontUrl = (f) => `https://cdn.jsdelivr.net/fontsource/fonts/${f.id}@latest/latin-${f.w}-normal.ttf`;

/** One stylesheet holding just the characters of every font's name. */
export function previewCssUrl() {
    const fams = FONTS.map((f) => {
        const fam = f.name.replace(/ /g, '+');
        return f.w === 400 ? `family=${fam}` : `family=${fam}:wght@${f.w}`;
    });
    const chars = [...new Set(FONTS.map((f) => f.name).join(''))].join('');
    return `https://fonts.googleapis.com/css2?${fams.join('&')}&text=${encodeURIComponent(chars)}&display=swap`;
}
