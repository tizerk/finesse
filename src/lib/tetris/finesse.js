import { SPAWN_POSITIONS, SHAPES, BOARD_WIDTH } from './constants';
import { rotateMatrix, KICKS } from './srs';

function getCurrentShape(type, rot) {
  let shape = SHAPES[type];
  for (let i = 0; i < rot; i++) {
    shape = rotateMatrix(shape, 1); // 1 is right/CW
  }
  return shape;
}

// Lightweight collision check for BFS
function isValid(piece) {
  for (let y = 0; y < piece.shape.length; y++) {
    for (let x = 0; x < piece.shape[y].length; x++) {
      if (piece.shape[y][x]) {
        const boardX = piece.x + x;
        if (boardX < 0 || boardX >= BOARD_WIDTH) return false;
      }
    }
  }
  return true;
}

function movePiece(piece, dx) {
  const nextPiece = { ...piece, x: piece.x + dx };
  if (isValid(nextPiece)) {
    return nextPiece;
  }
  return null;
}

function rotatePiece(piece, dir) {
  const nextShape = rotateMatrix(piece.shape, dir);
  let newRotation = (piece.rotation + dir);
  if (newRotation < 0) newRotation = (newRotation % 4 + 4) % 4;
  else if (newRotation > 3) newRotation = newRotation % 4;

  const nextPiece = { ...piece, shape: nextShape, rotation: newRotation };

  let kicks = [];
  if (dir === 2) {
    const stateKey = `${piece.rotation}->${newRotation}`;
    kicks = KICKS['180'][stateKey] || [[0, 0]];
  } else {
    const stateKey = `${piece.rotation}->${newRotation}`;
    if (piece.type === 'O') kicks = [[0, 0]];
    else if (piece.type === 'I') kicks = KICKS.I[stateKey];
    else kicks = KICKS.JLSTZ[stateKey];
  }

  for (let i = 0; i < kicks.length; i++) {
    const kick = kicks[i];
    const testPiece = { ...nextPiece, x: nextPiece.x + kick[0] }; // Ignore Y kicks since we assume empty board
    if (isValid(testPiece)) {
      return testPiece;
    }
  }
  return null;
}

export function generateFinesseTable() {
  const table = {};
  const pieceTypes = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];

  for (const type of pieceTypes) {
    table[type] = {};
    for (let r = 0; r < 4; r++) table[type][r] = {};

    const spawnX = SPAWN_POSITIONS[type].x;
    const q = [{ x: spawnX, rotation: 0, keys: 0, path: [] }];
    const visited = {};

    while (q.length > 0) {
      q.sort((a, b) => a.keys - b.keys);
      const curr = q.shift();

      const stateKey = `${curr.x},${curr.rotation}`;
      
      if (visited[stateKey] !== undefined) {
        if (visited[stateKey] === curr.keys) {
          // Add alternative optimal path
          table[type][curr.rotation][curr.x].sequences.push(curr.path);
        }
        continue;
      }

      visited[stateKey] = curr.keys;
      table[type][curr.rotation][curr.x] = { keys: curr.keys, sequences: [curr.path] };

      const basePiece = { type, shape: getCurrentShape(type, curr.rotation), x: curr.x, rotation: curr.rotation };

      // 1. Left
      let moved = movePiece(basePiece, -1);
      if (moved) q.push({ x: moved.x, rotation: moved.rotation, keys: curr.keys + 1, path: [...curr.path, 'Left'] });

      // 2. Right
      moved = movePiece(basePiece, 1);
      if (moved) q.push({ x: moved.x, rotation: moved.rotation, keys: curr.keys + 1, path: [...curr.path, 'Right'] });

      // 3. DAS Left
      moved = movePiece(basePiece, -1);
      if (moved) {
        while (true) {
          const next = movePiece(moved, -1);
          if (!next) break;
          moved = next;
        }
        q.push({ x: moved.x, rotation: moved.rotation, keys: curr.keys + 1, path: [...curr.path, 'DAS Left'] });
      }

      // 4. DAS Right
      moved = movePiece(basePiece, 1);
      if (moved) {
        while (true) {
          const next = movePiece(moved, 1);
          if (!next) break;
          moved = next;
        }
        q.push({ x: moved.x, rotation: moved.rotation, keys: curr.keys + 1, path: [...curr.path, 'DAS Right'] });
      }

      // Rotations
      const dirs = [
        { dir: 1, name: 'CW' },
        { dir: -1, name: 'CCW' }
      ];
      for (const { dir, name } of dirs) {
        const rotated = rotatePiece(basePiece, dir);
        if (rotated) {
          q.push({ x: rotated.x, rotation: rotated.rotation, keys: curr.keys + 1, path: [...curr.path, name] });
        }
      }
    }
  }
  return table;
}

export const FINESSE_TABLE = generateFinesseTable();
