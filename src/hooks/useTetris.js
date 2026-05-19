import { useEffect, useRef, useState } from 'react';
import { TetrisEngine } from '../lib/tetris/engine';

export function useTetris(config) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const [gameState, setGameState] = useState({
    score: 0,
    lines: 0,
    finesseFaults: 0,
    lastFinesseAdvice: null,
    holdPiece: null,
    nextPieces: [],
    gameOver: false,
  });

  useEffect(() => {
    if (!canvasRef.current) return;
    
    // Initialize engine
    const engine = new TetrisEngine(canvasRef.current, config);
    engineRef.current = engine;
    
    engine.onStateChange = (state) => {
      setGameState(prev => ({ ...prev, ...state }));
    };

    engine.start();

    const handleKeyDown = (e) => {
      if (e.target.tagName === 'INPUT') return;
      engine.handleKeyDown(e);
    };
    const handleKeyUp = (e) => {
      if (e.target.tagName === 'INPUT') return;
      engine.handleKeyUp(e);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      engine.stop();
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []); // recreate on config change? Usually better to update config dynamically.

  // Update config dynamically without recreating engine
  useEffect(() => {
    if (engineRef.current) {
       engineRef.current.config = { ...engineRef.current.config, ...config };
    }
  }, [config]);

  const reset = () => {
    if (engineRef.current) {
      engineRef.current.reset();
      engineRef.current.start();
      setGameState(prev => ({ ...prev, gameOver: false }));
    }
  };

  return { canvasRef, gameState, reset };
}
