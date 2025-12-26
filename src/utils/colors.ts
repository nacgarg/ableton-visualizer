// Ableton Live 11+ color palette (70 colors)
// Based on the actual Ableton color indices

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

const ABLETON_COLORS: RGBColor[] = [
  { r: 255, g: 92, b: 124 },   // 0: Rose
  { r: 255, g: 127, b: 127 },  // 1: Light coral
  { r: 255, g: 0, b: 0 },      // 2: Red
  { r: 255, g: 130, b: 0 },    // 3: Orange
  { r: 255, g: 165, b: 0 },    // 4: Light orange
  { r: 255, g: 194, b: 0 },    // 5: Gold
  { r: 255, g: 212, b: 0 },    // 6: Yellow
  { r: 255, g: 233, b: 0 },    // 7: Light yellow
  { r: 228, g: 255, b: 0 },    // 8: Yellow-green
  { r: 180, g: 255, b: 0 },    // 9: Lime
  { r: 120, g: 255, b: 0 },    // 10: Bright green
  { r: 69, g: 255, b: 0 },     // 11: Green
  { r: 0, g: 255, b: 0 },      // 12: Pure green
  { r: 0, g: 255, b: 99 },     // 13: Spring green
  { r: 205, g: 220, b: 57 },   // 14: Yellow-lime
  { r: 156, g: 204, b: 101 },  // 15: Light green
  { r: 139, g: 195, b: 74 },   // 16: Green
  { r: 124, g: 179, b: 66 },   // 17: Olive green
  { r: 76, g: 175, b: 80 },    // 18: Medium green
  { r: 56, g: 142, b: 60 },    // 19: Dark green
  { r: 0, g: 150, b: 136 },    // 20: Teal
  { r: 0, g: 172, b: 193 },    // 21: Cyan
  { r: 0, g: 188, b: 212 },    // 22: Light cyan
  { r: 0, g: 172, b: 212 },    // 23: Sky blue
  { r: 3, g: 155, b: 229 },    // 24: Light blue
  { r: 0, g: 188, b: 212 },    // 25: Cyan
  { r: 0, g: 151, b: 167 },    // 26: Dark cyan
  { r: 33, g: 150, b: 243 },   // 27: Blue
  { r: 30, g: 136, b: 229 },   // 28: Medium blue
  { r: 25, g: 118, b: 210 },   // 29: Royal blue
  { r: 63, g: 81, b: 181 },    // 30: Indigo
  { r: 57, g: 73, b: 171 },    // 31: Dark indigo
  { r: 103, g: 58, b: 183 },   // 32: Deep purple
  { r: 94, g: 53, b: 177 },    // 33: Purple
  { r: 156, g: 39, b: 176 },   // 34: Magenta
  { r: 142, g: 36, b: 170 },   // 35: Dark magenta
  { r: 194, g: 24, b: 91 },    // 36: Pink
  { r: 233, g: 30, b: 99 },    // 37: Hot pink
  { r: 244, g: 67, b: 54 },    // 38: Red
  { r: 229, g: 57, b: 53 },    // 39: Dark red
  { r: 255, g: 87, b: 34 },    // 40: Deep orange
  { r: 255, g: 112, b: 67 },   // 41: Orange
  { r: 255, g: 152, b: 0 },    // 42: Amber
  { r: 255, g: 167, b: 38 },   // 43: Light amber
  { r: 255, g: 193, b: 7 },    // 44: Yellow
  { r: 255, g: 202, b: 40 },   // 45: Light yellow
  { r: 255, g: 235, b: 59 },   // 46: Lemon
  { r: 255, g: 241, b: 118 },  // 47: Pale yellow
  { r: 192, g: 202, b: 51 },   // 48: Lime
  { r: 212, g: 225, b: 87 },   // 49: Light lime
  { r: 139, g: 195, b: 74 },   // 50: Green
  { r: 174, g: 213, b: 129 },  // 51: Light green
  { r: 102, g: 187, b: 106 },  // 52: Medium green
  { r: 129, g: 199, b: 132 },  // 53: Pale green
  { r: 38, g: 166, b: 154 },   // 54: Teal
  { r: 77, g: 182, b: 172 },   // 55: Light teal
  { r: 38, g: 198, b: 218 },   // 56: Turquoise
  { r: 77, g: 208, b: 225 },   // 57: Light turquoise
  { r: 66, g: 165, b: 245 },   // 58: Sky blue
  { r: 100, g: 181, b: 246 },  // 59: Light sky blue
  { r: 126, g: 87, b: 194 },   // 60: Purple
  { r: 149, g: 117, b: 205 },  // 61: Light purple
  { r: 171, g: 71, b: 188 },   // 62: Orchid
  { r: 186, g: 104, b: 200 },  // 63: Light orchid
  { r: 236, g: 64, b: 122 },   // 64: Pink
  { r: 240, g: 98, b: 146 },   // 65: Light pink
  { r: 239, g: 83, b: 80 },    // 66: Coral
  { r: 239, g: 154, b: 154 },  // 67: Light coral
  { r: 161, g: 136, b: 127 },  // 68: Brown
  { r: 188, g: 170, b: 164 },  // 69: Tan
];

// Default color for invalid indices
const DEFAULT_COLOR: RGBColor = { r: 150, g: 150, b: 150 };

export function getAbletonColor(index: number): RGBColor {
  if (index < 0 || index >= ABLETON_COLORS.length) {
    return DEFAULT_COLOR;
  }
  return ABLETON_COLORS[index];
}

export function colorToCSS(color: RGBColor, alpha: number = 1): string {
  if (alpha === 1) {
    return `rgb(${color.r}, ${color.g}, ${color.b})`;
  }
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alpha})`;
}

export function lightenColor(color: RGBColor, amount: number): RGBColor {
  return {
    r: Math.min(255, color.r + 255 * amount),
    g: Math.min(255, color.g + 255 * amount),
    b: Math.min(255, color.b + 255 * amount),
  };
}

export function darkenColor(color: RGBColor, amount: number): RGBColor {
  return {
    r: Math.max(0, color.r - 255 * amount),
    g: Math.max(0, color.g - 255 * amount),
    b: Math.max(0, color.b - 255 * amount),
  };
}
