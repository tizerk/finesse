"use client";

import { useState } from 'react';
import { useTetris } from '../hooks/useTetris';
import { COLORS, SHAPES } from '../lib/tetris/constants';

function PiecePreview({ type }) {
  if (!type) return <div className="piece-preview-empty" />;
  const shape = SHAPES[type];
  const color = COLORS[type];

  return (
    <div className="piece-preview">
      {shape.map((row, y) => (
        <div key={y} className="piece-row">
          {row.map((cell, x) => (
            <div
              key={x}
              className={`piece-cell ${cell ? 'filled' : ''}`}
              style={{ backgroundColor: cell ? color : 'transparent' }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  const [config, setConfig] = useState({
    das: 150,
    arr: 0,
    sdf: 40,
    lockDelay: 500,
    lockLimit: 15,
    dasCutDelay: 0,
    strictMode: false,
  });

  const [showSettings, setShowSettings] = useState(false);
  const { canvasRef, gameState, reset } = useTetris(config);

  const handleConfigChange = (key, value) => {
    setConfig(prev => ({ ...prev, [key]: Number(value) }));
  };

  return (
    <main className="game-container">
      <header className="game-header">
        <h1>optimino</h1>
        <button className="settings-btn" onClick={() => setShowSettings(true)}>Settings</button>
      </header>

      <div className="game-area">
        <div className="side-panel left-panel">
          <div className="panel-box hold-box">
            <h2>HOLD</h2>
            <div className="preview-container">
               <PiecePreview type={gameState.holdPiece} />
            </div>
          </div>
          
          <div className="stats-box">
             <div className="stat">
               <label>SCORE</label>
               <span>{gameState.score}</span>
             </div>
             <div className="stat">
               <label>LINES</label>
               <span>{gameState.lines}</span>
             </div>
             <div className="stat" style={{ marginTop: '0.5rem' }}>
               <label>FINESSE FAULTS</label>
               <span>{gameState.finesseFaults}</span>
             </div>
          </div>
        </div>

        <div className="board-container">
          <canvas 
            ref={canvasRef} 
            className="tetris-board"
            width={300}
            height={600}
          />
          {gameState.lastFinesseAdvice && (
            <div style={{ position: 'absolute', bottom: -50, width: '100%', textAlign: 'center', fontSize: '0.85rem', color: '#ef4444' }}>
              <strong>Optimal:</strong><br />
              {gameState.lastFinesseAdvice.map(s => s.join(' → ')).join(' OR ')}
            </div>
          )}
          {gameState.gameOver && (
            <div className="game-over-overlay">
              <h2>GAME OVER</h2>
              <button onClick={reset}>RETRY</button>
            </div>
          )}
        </div>

        <div className="side-panel right-panel">
          <div className="panel-box next-box">
            <h2>NEXT</h2>
            <div className="next-queue">
              {gameState.nextPieces.map((piece, i) => (
                <div key={i} className="preview-container">
                  <PiecePreview type={piece} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showSettings && (
        <div className="settings-overlay">
          <div className="settings-modal">
            <h2>Settings</h2>
            
            <div className="setting-group">
              <label>DAS (ms): {config.das}</label>
              <input type="range" min="0" max="500" value={config.das} onChange={(e) => handleConfigChange('das', e.target.value)} />
            </div>

            <div className="setting-group">
              <label>ARR (ms): {config.arr}</label>
              <input type="range" min="0" max="100" value={config.arr} onChange={(e) => handleConfigChange('arr', e.target.value)} />
            </div>

            <div className="setting-group">
              <label>Lock Delay (ms): {config.lockDelay}</label>
              <input type="range" min="0" max="1000" value={config.lockDelay} onChange={(e) => handleConfigChange('lockDelay', e.target.value)} />
            </div>

            <div className="setting-group" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <label>Strict Mode</label>
              <input type="checkbox" checked={config.strictMode} onChange={(e) => handleConfigChange('strictMode', e.target.checked)} />
            </div>

            <div className="setting-group">
              <label>DAS Cut Delay (ms): {config.dasCutDelay}</label>
              <input type="range" min="0" max="100" value={config.dasCutDelay} onChange={(e) => handleConfigChange('dasCutDelay', e.target.value)} />
            </div>
            
            <button className="close-btn" onClick={() => { setShowSettings(false); canvasRef.current?.focus(); }}>Close</button>
          </div>
        </div>
      )}
    </main>
  );
}
