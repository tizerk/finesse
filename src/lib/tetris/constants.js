export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 40;
export const VISIBLE_HEIGHT = 20;

export const SHAPES = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0],
  ],
  O: [
    [1, 1],
    [1, 1],
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0],
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0],
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0],
  ],
};

export const COLORS = {
  I: '#00FFFF', // Cyan
  J: '#0000FF', // Blue
  L: '#FFA500', // Orange
  O: '#FFFF00', // Yellow
  S: '#00FF00', // Green
  T: '#800080', // Purple
  Z: '#FF0000', // Red
  GHOST: 'rgba(255, 255, 255, 0.2)', // Ghost piece color
};

export const SPAWN_POSITIONS = {
  I: { x: 3, y: 18 }, // y = 18 is visually above visible board in a 40-height board. Wait, if matrix is 0-39 and bottom is 39: actually usually spawn is rows 20/21.
  J: { x: 3, y: 19 },
  L: { x: 3, y: 19 },
  O: { x: 4, y: 19 },
  S: { x: 3, y: 19 },
  T: { x: 3, y: 19 },
  Z: { x: 3, y: 19 },
};

// Assuming matrix[y][x] where y goes from 0 (top) to 39 (bottom)
// Actually, it's easier to spawn at y = 19 (which is the row just above the visible area 20-39).
