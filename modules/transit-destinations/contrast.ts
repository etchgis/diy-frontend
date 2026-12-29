// Text color for light rows whose own text color is hard to read.
export const DARK_TEXT = '#192F51';

// Relative brightness from 0 to 1, as WCAG defines it for contrast.
function luminance(color: string) {
  const hex = color.replace(/^#/, '');
  const rgb = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
  const channel = (offset: number) => {
    const value = parseInt(rgb.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

// The chosen text color when it has a contrast of at least 4.5 to 1 with the background,
// else dark blue or white, whichever is easier to read.
export function readableTextColor(background: string, preferred: string) {
  const base = luminance(background);
  const contrast = (color: string) => {
    const text = luminance(color);
    return (Math.max(base, text) + 0.05) / (Math.min(base, text) + 0.05);
  };

  if (contrast(preferred) >= 4.5) return preferred;
  return contrast(DARK_TEXT) > contrast('#ffffff') ? DARK_TEXT : '#ffffff';
}
