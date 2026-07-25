"use client";

import { useState, useEffect } from 'react';
import { useTetris } from '../hooks/useTetris';
import { COLORS, SHAPES } from '../lib/tetris/constants';
import { generateBaselineSequence, generatePersonalizedBatch } from '../lib/tetris/drill';
import { getProfile, saveDrillResults, getAllPlacementStats, clearProgress } from '../lib/db';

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
  const [modalConfig, setModalConfig] = useState(null);
  const [profile, setProfile] = useState(null);
  const { canvasRef, gameState, engineRef, reset } = useTetris(config);

  const fetchProfile = async () => {
    try {
      const p = await getProfile();
      setProfile(p);
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleStartPersonalized = async () => {
    try {
      const stats = await getAllPlacementStats();
      const sequence = generatePersonalizedBatch(stats, 50);
      engineRef.current?.startDrill(sequence, false); // Not baseline
      setShowSettings(false);
      canvasRef.current?.focus();
    } catch(e) { console.error(e); }
  };

  const handleStartBaseline = () => {
     engineRef.current?.startDrill(generateBaselineSequence(100), true);
     setShowSettings(false);
     canvasRef.current?.focus();
  };

  const handleResetData = () => {
     setModalConfig({
       title: "Reset Progress?",
       message: "This will permanently wipe your current training data and stats. Are you sure?",
       confirmText: "Yes, Wipe Data",
       cancelText: "Cancel",
       onConfirm: async () => {
          await clearProgress();
          await fetchProfile();
          setModalConfig(null);
       },
       onCancel: () => setModalConfig(null)
     });
  };

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.onDrillComplete = async (results, isBaseline) => {
        try {
          await saveDrillResults(results, isBaseline);
          await fetchProfile();
          if (isBaseline) {
            setModalConfig({
               title: "Baseline Complete",
               message: "Your baseline results have been saved locally. You can now start Personalized Training.",
               confirmText: "Awesome!",
               onConfirm: () => { setModalConfig(null); canvasRef.current?.focus(); }
            });
          } else {
            setModalConfig({
               title: "Training Complete",
               message: "Training Batch Complete! Start another personalized batch?",
               confirmText: "Keep Going",
               cancelText: "Take a Break",
               onConfirm: () => {
                  setModalConfig(null);
                  handleStartPersonalized();
               },
               onCancel: () => { setModalConfig(null); canvasRef.current?.focus(); }
            });
          }
        } catch (e) {
          console.error("Failed to save results", e);
        }
      };
    }
  }, [engineRef]);

  const handleConfigChange = (key, value) => {
    setConfig(prev => ({ ...prev, [key]: typeof value === 'boolean' ? value : Number(value) }));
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
             
             {gameState.drillTotal && (
               <div className="stat" style={{ marginTop: '0.5rem' }}>
                 <label style={{ color: '#3b82f6' }}>DRILL PROGRESS</label>
                 <span style={{ color: '#3b82f6' }}>{gameState.drillProgress} / {gameState.drillTotal}</span>
               </div>
             )}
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
              <label>Strict Mode (Instant Retry)</label>
              <input type="checkbox" checked={config.strictMode} onChange={(e) => handleConfigChange('strictMode', e.target.checked)} />
            </div>

            <div className="setting-group" style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {!profile?.baselineCompleted ? (
                <button 
                  onClick={handleStartBaseline}
                  style={{ padding: '0.75rem', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', width: '100%' }}>
                  Start Baseline Test (100 Pieces)
                </button>
              ) : (
                <>
                  <button 
                    onClick={handleStartPersonalized}
                    style={{ padding: '0.75rem', background: '#22c55e', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', width: '100%' }}>
                    Start Personalized Training (50 Pieces)
                  </button>
                  <button 
                    onClick={handleResetData}
                    style={{ padding: '0.75rem', background: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', width: '100%' }}>
                    Reset All Data
                  </button>
                </>
              )}
            </div>

            <div className="setting-group">
              <label>DAS Cut Delay (ms): {config.dasCutDelay}</label>
              <input type="range" min="0" max="100" value={config.dasCutDelay} onChange={(e) => handleConfigChange('dasCutDelay', e.target.value)} />
            </div>
            
            <button className="close-btn" onClick={() => { setShowSettings(false); canvasRef.current?.focus(); }}>Close</button>
          </div>
        </div>
      )}

      {modalConfig && (
        <div className="settings-overlay">
          <div className="settings-modal" style={{ maxWidth: '400px', textAlign: 'center' }}>
            <h2 style={{ marginBottom: '1rem' }}>{modalConfig.title}</h2>
            <p style={{ marginBottom: '2rem', color: '#9ca3af' }}>{modalConfig.message}</p>
            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
              <button 
                onClick={modalConfig.onConfirm}
                style={{ padding: '0.75rem 1.5rem', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
                {modalConfig.confirmText}
              </button>
              {modalConfig.onCancel && (
                <button 
                  onClick={modalConfig.onCancel}
                  style={{ padding: '0.75rem 1.5rem', background: '#374151', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
                  {modalConfig.cancelText}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
