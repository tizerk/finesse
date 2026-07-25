import { SHAPES, BOARD_WIDTH, BOARD_HEIGHT } from './constants';
import { rotateMatrix } from './srs';
import { FINESSE_TABLE } from './finesse';

export function generateTarget(pieceType, rotation, x) {
  let shape = SHAPES[pieceType];
  for (let i = 0; i < rotation; i++) shape = rotateMatrix(shape, 1);
  
  let shapeHeight = 0;
  for(let r=0; r<shape.length; r++) {
    for(let c=0; c<shape[r].length; c++) {
      if(shape[r][c]) shapeHeight = Math.max(shapeHeight, r + 1);
    }
  }

  const matrix = Array.from({ length: BOARD_HEIGHT }, () => Array(BOARD_WIDTH).fill(null));
  const targetY = BOARD_HEIGHT - shapeHeight;
  
  return { matrix, targetY };
}

function getPossibleTargets() {
  const pieceTypes = ['I', 'J', 'L', 'O', 'S', 'T', 'Z'];
  const possibleTargets = [];
  
  for (const type of pieceTypes) {
    for (let r = 0; r < 4; r++) {
      for (let x = 0; x < 10; x++) {
        const data = FINESSE_TABLE[type][r][x];
        if (data !== undefined) {
          let mechanicId = 'complex';
          if (data.keys === 0) mechanicId = 'zero_movement';
          else if (data.keys === 1) {
            const isDAS = data.sequences.some(s => s.includes('DAS Left') || s.includes('DAS Right'));
            mechanicId = isDAS ? 'wall_das' : 'single_tap';
          } else if (data.keys === 2) {
             const isDoubleTap = data.sequences.some(s => (s.includes('Left') && s.length===2 && s[0]==='Left') || (s.includes('Right') && s.length===2 && s[0]==='Right'));
             const isTapBack = data.sequences.some(s => (s.includes('DAS Left') && s.includes('Right')) || (s.includes('DAS Right') && s.includes('Left')));
             if (isTapBack) mechanicId = 'das_tap_back';
             else if (isDoubleTap) mechanicId = 'double_tap';
          }
          
          possibleTargets.push({
             pieceType: type,
             rotation: r,
             x,
             keys: data.keys,
             mechanicId,
             id: `${type}_${r}_${x}`
          });
        }
      }
    }
  }
  return possibleTargets;
}

export function generateBaselineSequence(length = 100) {
  const sequence = [];
  const possibleTargets = getPossibleTargets();
  
  for (let i = 0; i < length; i++) {
    const target = possibleTargets[Math.floor(Math.random() * possibleTargets.length)];
    sequence.push(target);
  }
  
  return sequence;
}

export function generatePersonalizedBatch(stats, length = 50) {
  const sequence = [];
  const possibleTargets = getPossibleTargets();

  // Calculate global avg time to normalize speed component
  let globalTotalTime = 0;
  let globalAttempts = 0;
  for (const s of stats) {
    if (s.attempts > 0) {
      globalTotalTime += s.totalTime;
      globalAttempts += s.attempts;
    }
  }
  const globalAvgTime = globalAttempts > 0 ? globalTotalTime / globalAttempts : 1000;

  // Calculate weakness scores
  let totalWeight = 0;
  for (const target of possibleTargets) {
    const stat = stats.find(s => s.id === target.id);
    let faultRate = 0;
    let avgTime = globalAvgTime;

    if (stat && stat.attempts > 0) {
      faultRate = stat.faults / stat.attempts;
      avgTime = stat.totalTime / stat.attempts;
    } else {
      // Untested pieces have high weakness score to force testing
      faultRate = 0.5; // 50% fault rate equivalent priority
    }

    // Weighting: 70% Accuracy / 30% Speed
    // Normalize time against global average. Capped at 2x global average.
    const timeRatio = Math.min(avgTime / globalAvgTime, 2);
    target.weaknessScore = (faultRate * 0.7) + (timeRatio * 0.3);
    
    // Add small minimum weight to ensure everything has a >0% chance
    target.weaknessScore += 0.05; 
    
    totalWeight += target.weaknessScore;
  }

  for (let i = 0; i < length; i++) {
    let r = Math.random() * totalWeight;
    for (const target of possibleTargets) {
      r -= target.weaknessScore;
      if (r <= 0) {
        sequence.push(target);
        break;
      }
    }
  }
  
  return sequence;
}
