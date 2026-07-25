import { BOARD_WIDTH, BOARD_HEIGHT, VISIBLE_HEIGHT, SHAPES, COLORS, SPAWN_POSITIONS } from './constants';
import { KICKS, rotateMatrix } from './srs';
import { Randomizer } from './randomizer';

import { FINESSE_TABLE } from './finesse';
import { generateTarget } from './drill';

export class TetrisEngine {
  constructor(canvas, config = {}) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.config = {
      das: 150,
      arr: 0,
      sdf: 40,
      lockDelay: 500,
      lockLimit: 15,
      dasCutDelay: 0,
      gravity: 1000, // ms per row drop
      strictMode: false,
      ...config
    };

    this.matrix = Array.from({ length: BOARD_HEIGHT }, () => Array(BOARD_WIDTH).fill(null));
    this.randomizer = new Randomizer();
    this.currentPiece = null;
    this.holdPiece = null;
    this.hasHeld = false;
    this.score = 0;
    this.lines = 0;
    this.finesseFaults = 0;
    this.currentKeystrokes = 0;

    // Drill Mode State
    this.drillSequence = null;
    this.drillResults = [];
    this.currentTarget = null;
    this.currentTargetY = null;
    this.drillPieceStartTime = 0;

    this.lockTimer = 0;
    this.lockMoves = 0;
    this.lowestY = 0;

    this.keys = new Set();
    this.keyTimers = {}; 
    this.dcdTimer = 0;

    this.lastTime = performance.now();
    this.dropTimer = 0;
    this.isRunning = false;

    this.onStateChange = null;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.loop = this.loop.bind(this);

    this.initControls();
  }

  start() {
    if (!this.currentPiece) this.spawnPiece();
    this.isRunning = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.loop);
  }

  stop() {
    this.isRunning = false;
  }

  initControls() {
    this.keyMap = {
      'z': 'rotateLeft',
      'x': 'rotateRight',
      'a': 'rotate180',
      'c': 'hold',
      ' ': 'hardDrop',
      'ArrowLeft': 'left',
      'ArrowRight': 'right',
      'ArrowDown': 'softDrop',
      'r': 'retry'
    };
  }

  handleKeyDown(e) {
    const action = this.keyMap[e.key];
    if (!action || !this.isRunning) return;
    
    if (e.key === ' ') e.preventDefault(); // prevent scrolling
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();

    if (!this.keys.has(action)) {
      this.keys.add(action);
      this.keyTimers[action] = 0;
      
      this.processAction(action);
    }
  }

  handleKeyUp(e) {
    const action = this.keyMap[e.key];
    if (action) {
      this.keys.delete(action);
      this.keyTimers[action] = 0;
    }
  }

  processAction(action) {
    if (['left', 'right', 'rotateLeft', 'rotateRight'].includes(action)) {
      this.currentKeystrokes++;
    } else if (action === 'rotate180') {
      this.currentKeystrokes += 2;
    }

    switch(action) {
      case 'left':
        this.move(-1, 0);
        break;
      case 'right':
        this.move(1, 0);
        break;
      case 'rotateLeft':
        this.rotate(-1);
        break;
      case 'rotateRight':
        this.rotate(1);
        break;
      case 'rotate180':
        this.rotate(2);
        break;
      case 'hardDrop':
        this.hardDrop();
        break;
      case 'hold':
        this.hold();
        break;
      case 'retry':
        this.reset();
        break;
    }
  }

  startDrill(sequence, isBaseline = false) {
    this.drillSequence = sequence;
    this.isBaseline = isBaseline;
    this.drillResults = [];
    this.score = 0;
    this.lines = 0;
    this.finesseFaults = 0;
    this.holdPiece = null;
    this.spawnPiece();
    this.notify();
  }

  reset() {
    this.drillSequence = null;
    this.matrix = Array.from({ length: BOARD_HEIGHT }, () => Array(BOARD_WIDTH).fill(null));
    this.randomizer = new Randomizer();
    this.score = 0;
    this.lines = 0;
    this.finesseFaults = 0;
    this.holdPiece = null;
    this.spawnPiece();
    this.notify();
  }

  spawnPiece(type = null) {
    if (this.drillSequence && this.drillSequence.length > 0) {
      if (!type) { // If type is passed (e.g. strict mode retry), don't pop a new one
        this.currentTarget = this.drillSequence.shift();
      }
      type = this.currentTarget.pieceType;
      
      const { matrix, targetY } = generateTarget(type, this.currentTarget.rotation, this.currentTarget.x);
      this.matrix = matrix;
      this.currentTargetY = targetY;
      this.drillPieceStartTime = performance.now();
    } else if (this.drillSequence && this.drillSequence.length === 0) {
       // Drill finished!
       if (this.onDrillComplete) {
         this.onDrillComplete(this.drillResults, this.isBaseline);
       }
       this.drillSequence = null;
       this.reset();
       return;
    } else {
      type = type || this.randomizer.next();
      this.currentTarget = null;
    }

    this.currentPiece = {
      type,
      shape: SHAPES[type],
      x: SPAWN_POSITIONS[type].x,
      y: SPAWN_POSITIONS[type].y, // Spawn positions are normally around row 19 (invisible above row 20)
      rotation: 0
    };
    this.hasHeld = false;
    this.lockTimer = 0;
    this.lockMoves = 0;
    this.dropTimer = 0;
    this.currentKeystrokes = 0;
    this.usedSoftDrop = false;
    
    // DCD logic
    if (this.config.dasCutDelay > 0 && (this.keys.has('left') || this.keys.has('right'))) {
        this.dcdTimer = this.config.dasCutDelay;
    }

    if (!this.isValid(this.currentPiece)) {
      this.stop(); // Game over
      if (this.onStateChange) this.onStateChange({ gameOver: true });
    }
    
    this.lowestY = this.currentPiece.y;
    this.notify();
  }

  hold() {
    if (this.hasHeld) return;
    const type = this.currentPiece.type;
    if (this.holdPiece) {
      this.spawnPiece(this.holdPiece);
    } else {
      this.spawnPiece();
    }
    this.holdPiece = type;
    this.hasHeld = true;
    this.notify();
  }

  isValid(piece) {
    for (let y = 0; y < piece.shape.length; y++) {
      for (let x = 0; x < piece.shape[y].length; x++) {
        if (piece.shape[y][x]) {
          const boardX = piece.x + x;
          const boardY = piece.y + y;
          if (boardX < 0 || boardX >= BOARD_WIDTH || boardY >= BOARD_HEIGHT) return false;
          // boardY < 0 is allowed (above board)
          if (boardY >= 0 && this.matrix[boardY][boardX]) return false;
        }
      }
    }
    return true;
  }

  move(dx, dy) {
    const nextPiece = { ...this.currentPiece, x: this.currentPiece.x + dx, y: this.currentPiece.y + dy };
    if (this.isValid(nextPiece)) {
      this.currentPiece = nextPiece;
      if (dy > 0) {
          // downward movement resets lock moves? Only on normal fall or also soft drop? Usually any successful move/rotate can reset lock delay.
      }
      this.resetLockDelay();
      return true;
    }
    return false;
  }

  rotate(dir) { // 1 = right, -1 = left, 2 = 180
    const nextShape = rotateMatrix(this.currentPiece.shape, dir);
    let newRotation = (this.currentPiece.rotation + dir);
    if (newRotation < 0) newRotation = (newRotation % 4 + 4) % 4;
    else if (newRotation > 3) newRotation = newRotation % 4;

    const nextPiece = { ...this.currentPiece, shape: nextShape, rotation: newRotation };

    // SRS Kick tests
    const pieceType = this.currentPiece.type;
    let kicks = [];
    if (dir === 2) {
      const stateKey = `${this.currentPiece.rotation}->${newRotation}`;
      kicks = KICKS['180'][stateKey] || [[0, 0]];
    } else {
      const stateKey = `${this.currentPiece.rotation}->${newRotation}`;
      if (pieceType === 'O') kicks = [[0, 0]];
      else if (pieceType === 'I') kicks = KICKS.I[stateKey];
      else kicks = KICKS.JLSTZ[stateKey];
    }

    for (let i = 0; i < kicks.length; i++) {
      const kick = kicks[i];
      const testPiece = { ...nextPiece, x: nextPiece.x + kick[0], y: nextPiece.y + kick[1] }; // kick y is inverted because y+ is down
      if (this.isValid(testPiece)) {
        this.currentPiece = testPiece;
        this.resetLockDelay();
        return true;
      }
    }
    return false;
  }

  resetLockDelay() {
    if (this.currentPiece.y > this.lowestY) {
      this.lowestY = this.currentPiece.y;
      this.lockMoves = 0;
      this.lockTimer = 0;
    } else {
      this.lockMoves++;
      if (this.lockMoves < this.config.lockLimit) {
        this.lockTimer = 0;
      }
    }
  }

  hardDrop() {
    let dropped = false;
    while (this.move(0, 1)) {
      dropped = true;
    }
    this.score += dropped ? 2 : 0;
    this.lock(true);
  }

  piecesMatch(p1, y1, p2, y2) {
    const getCoords = (p, baseY) => {
      const coords = [];
      for (let r = 0; r < p.shape.length; r++) {
        for (let c = 0; c < p.shape[r].length; c++) {
          if (p.shape[r][c]) {
            coords.push(`${p.x + c},${baseY + r}`);
          }
        }
      }
      return coords.sort().join('|');
    };
    return getCoords(p1, y1) === getCoords(p2, y2);
  }

  lock(isHardDrop = false) {
    const piece = this.currentPiece;
    let faultDetected = false;
    
    // Evaluate Finesse Fault
    if (!this.usedSoftDrop && isHardDrop && FINESSE_TABLE[piece.type] && FINESSE_TABLE[piece.type][piece.rotation] && FINESSE_TABLE[piece.type][piece.rotation][piece.x] !== undefined) {
      const optimalData = FINESSE_TABLE[piece.type][piece.rotation][piece.x];
      if (this.currentKeystrokes !== optimalData.keys) {
        this.finesseFaults++;
        this.lastFinesseAdvice = (this.currentTarget && this.isBaseline) ? null : optimalData.sequences;
        faultDetected = true;
      } else {
        this.lastFinesseAdvice = null;
      }
    } else {
      this.lastFinesseAdvice = null;
    }

    if (this.currentTarget) {
       const shape = SHAPES[this.currentTarget.pieceType];
       let rotated = shape;
       for (let i=0; i<this.currentTarget.rotation; i++) rotated = rotateMatrix(rotated, 1);
       const targetPiece = { shape: rotated, x: this.currentTarget.x };
       
       const placementSuccess = this.piecesMatch(piece, piece.y, targetPiece, this.currentTargetY);
       const overallFault = !placementSuccess || faultDetected;
       
       const time = performance.now() - this.drillPieceStartTime;
       this.drillResults.push({
         mechanicId: this.currentTarget.mechanicId,
         pieceId: this.currentTarget.id,
         fault: overallFault,
         time
       });
       
       if (overallFault && this.config.strictMode && !this.isBaseline) {
         this.drillSequence.unshift(this.currentTarget);
         this.spawnPiece(piece.type);
         this.notify();
         return;
       }
    } else {
       if (faultDetected && this.config.strictMode) {
          this.spawnPiece(piece.type);
          this.notify();
          return;
       }
    }

    for (let y = 0; y < piece.shape.length; y++) {
      for (let x = 0; x < piece.shape[y].length; x++) {
        if (piece.shape[y][x]) {
          const boardY = piece.y + y;
          if (boardY < 0) {
             // Game over if locked out
             this.stop();
             if (this.onStateChange) this.onStateChange({ gameOver: true });
             return;
          }
          this.matrix[boardY][piece.x + x] = piece.type;
        }
      }
    }
    this.clearLines();
    this.spawnPiece();
  }

  clearLines() {
    let linesCleared = 0;
    for (let y = BOARD_HEIGHT - 1; y >= 0; y--) {
      if (this.matrix[y].every(cell => cell !== null)) {
        this.matrix.splice(y, 1);
        this.matrix.unshift(Array(BOARD_WIDTH).fill(null));
        linesCleared++;
        y++; // Check the same row again since rows shifted down
      }
    }
    if (linesCleared > 0) {
      this.lines += linesCleared;
      this.score += linesCleared * 100; // simple scoring
      this.notify();
    }
  }

  getGhost() {
    const ghost = { ...this.currentPiece };
    while (this.isValid({ ...ghost, y: ghost.y + 1 })) {
      ghost.y++;
    }
    return ghost;
  }

  update(dt) {
    if (!this.currentPiece) return;

    // DAS / ARR logic
    if (this.dcdTimer > 0) {
        this.dcdTimer -= dt;
    } else {
        const leftHeld = this.keys.has('left');
        const rightHeld = this.keys.has('right');

        if (leftHeld && rightHeld) {
          // both held, usually last pressed wins, but simple implementation: do nothing or cancel out
        } else if (leftHeld || rightHeld) {
          const dirStr = leftHeld ? 'left' : 'right';
          this.keyTimers[dirStr] += dt;
          
          if (this.keyTimers[dirStr] >= this.config.das) {
            // ARR Phase
            if (this.config.arr === 0) {
              // Instant ARR: move to wall
              while(this.move(leftHeld ? -1 : 1, 0)) {}
            } else {
              let arrTicks = Math.floor((this.keyTimers[dirStr] - this.config.das) / this.config.arr);
              for(let i=0; i<arrTicks; i++) {
                 this.move(leftHeld ? -1 : 1, 0);
              }
              // Adjust timer to remainder to prevent exponential speedup
              this.keyTimers[dirStr] = this.config.das + ((this.keyTimers[dirStr] - this.config.das) % this.config.arr);
            }
          }
        }
    }

    // Gravity
    if (this.keys.has('softDrop')) {
      this.usedSoftDrop = true;
      this.dropTimer += dt * this.config.sdf;
    } else {
      this.dropTimer += dt;
    }
    
    while (this.dropTimer >= this.config.gravity) {
      this.dropTimer -= this.config.gravity;
      if (!this.move(0, 1)) {
        // Can't move down, so we start locking
      }
    }

    // Lock delay
    const ghost = this.getGhost();
    if (this.currentPiece.y === ghost.y) {
       this.lockTimer += dt;
       if (this.lockTimer >= this.config.lockDelay) {
          this.lock();
       }
    } else {
       this.lockTimer = 0; // if piece falls, lock timer is reset
    }
  }

  draw() {
    if (!this.ctx) return;
    
    // Wait, the canvas handles the visual board.
    // CSS sets size, we just need to render the grid.
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = rect.width;
    this.canvas.height = rect.height;
    
    const cellW = this.canvas.width / BOARD_WIDTH;
    const cellH = this.canvas.height / VISIBLE_HEIGHT;

    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Draw Matrix
    for (let y = BOARD_HEIGHT - VISIBLE_HEIGHT; y < BOARD_HEIGHT; y++) {
      for (let x = 0; x < BOARD_WIDTH; x++) {
        if (this.matrix[y][x]) {
          let color = this.matrix[y][x];
          if (COLORS[color]) color = COLORS[color];
          this.drawCell(x, y - (BOARD_HEIGHT - VISIBLE_HEIGHT), color, cellW, cellH);
        }
      }
    }

    if (this.currentPiece) {
      // Draw Ghost
      const ghost = this.getGhost();
      
      let isMatch = false;
      if (this.currentTarget) {
         const shape = SHAPES[this.currentTarget.pieceType];
         let rotated = shape;
         for (let i=0; i<this.currentTarget.rotation; i++) rotated = rotateMatrix(rotated, 1);
         const targetPiece = { shape: rotated, x: this.currentTarget.x };
         isMatch = this.piecesMatch(ghost, ghost.y, targetPiece, this.currentTargetY);
      }
      
      for (let y = 0; y < ghost.shape.length; y++) {
        for (let x = 0; x < ghost.shape[y].length; x++) {
          if (ghost.shape[y][x]) {
            const vy = ghost.y + y - (BOARD_HEIGHT - VISIBLE_HEIGHT);
            if (vy >= 0) {
              // Draw ghost as a hollow outline
              this.drawCell(ghost.x + x, vy, 'rgba(0,0,0,0)', cellW, cellH, true, false, isMatch);
            }
          }
        }
      }

      // Draw Piece
      for (let y = 0; y < this.currentPiece.shape.length; y++) {
        for (let x = 0; x < this.currentPiece.shape[y].length; x++) {
          if (this.currentPiece.shape[y][x]) {
            const vy = this.currentPiece.y + y - (BOARD_HEIGHT - VISIBLE_HEIGHT);
            if (vy >= 0) {
               this.drawCell(this.currentPiece.x + x, vy, COLORS[this.currentPiece.type], cellW, cellH);
            }
          }
        }
      }
    }
    
    // Draw Target Silhouette
    if (this.currentTarget) {
       const shape = SHAPES[this.currentTarget.pieceType];
       let rotated = shape;
       for (let i=0; i<this.currentTarget.rotation; i++) rotated = rotateMatrix(rotated, 1);
       
       for (let r = 0; r < rotated.length; r++) {
         for (let c = 0; c < rotated[r].length; c++) {
           if (rotated[r][c]) {
             const vy = this.currentTargetY + r - (BOARD_HEIGHT - VISIBLE_HEIGHT);
             if (vy >= 0) {
               // Render target as a faint solid fill of the piece's actual color
               
               // convert hex to rgba for faint fill
               let hex = COLORS[this.currentTarget.pieceType];
               let rVal = parseInt(hex.slice(1, 3), 16);
               let gVal = parseInt(hex.slice(3, 5), 16);
               let bVal = parseInt(hex.slice(5, 7), 16);
               
               this.drawCell(this.currentTarget.x + c, vy, `rgba(${rVal}, ${gVal}, ${bVal}, 0.3)`, cellW, cellH, false, true);
             }
           }
         }
       }
    }
  }

  drawCell(x, y, color, w, h, isGhost = false, isTarget = false, isMatchedGhost = false) {
    if (color !== 'rgba(0,0,0,0)') {
      this.ctx.fillStyle = color;
      this.ctx.fillRect(x * w, y * h, w, h);
    }
    
    if (!isGhost && !isTarget) {
      this.ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(x * w, y * h, w, h);
    }
    if (isGhost) {
      this.ctx.strokeStyle = isMatchedGhost ? '#22c55e' : 'rgba(255, 255, 255, 0.5)'; // Green if matched, otherwise white outline
      this.ctx.lineWidth = isMatchedGhost ? 3 : 2;
      this.ctx.strokeRect(x * w + 1, y * h + 1, w - 2, h - 2);
    }
    if (isTarget) {
      // No border for target, just the faint solid fill
    }
  }

  loop(time) {
    if (!this.isRunning) return;
    const dt = time - this.lastTime;
    this.lastTime = time;

    this.update(dt);
    this.draw();

    requestAnimationFrame(this.loop);
  }

  notify() {
    if (this.onStateChange) {
      this.onStateChange({
        score: this.score,
        lines: this.lines,
        finesseFaults: this.finesseFaults,
        lastFinesseAdvice: this.lastFinesseAdvice,
        holdPiece: this.holdPiece,
        nextPieces: this.randomizer.getQueue(5),
        drillProgress: this.drillSequence ? this.drillResults.length : null,
        drillTotal: this.drillSequence ? this.drillResults.length + this.drillSequence.length + (this.currentTarget ? 1 : 0) : null
      });
    }
  }
}
