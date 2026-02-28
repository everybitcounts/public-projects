import React, { useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Application } from 'pixi.js';
import { useGameStore } from './store/gameStore';
import { MainMenu } from './components/MainMenu';
import { GameScreen } from './screens/GameScreen';
import { Leaderboard } from './components/Leaderboard';
import { Settings } from './components/Settings';
import { AudioManager } from './game/managers/AudioManager';

export const App: React.FC = () => {
  const pixiAppRef = useRef<Application | null>(null);
  const { initializeGame, setPixiApp } = useGameStore();

  useEffect(() => {
    const initPixi = async () => {
      // Initialize PixiJS application with WebGL/WebGPU
      const app = new Application();
      await app.init({
        width: window.innerWidth,
        height: window.innerHeight,
        backgroundColor: 0x0a0a1a,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
        antialias: true,
        powerPreference: 'high-performance',
      });

      pixiAppRef.current = app;
      setPixiApp(app);

      // Initialize audio manager
      AudioManager.initialize();

      // Initialize game state
      await initializeGame();

      // Handle resize
      const handleResize = () => {
        if (pixiAppRef.current) {
          pixiAppRef.current.renderer.resize(
            window.innerWidth,
            window.innerHeight
          );
        }
      };
      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
        app.destroy(true);
      };
    };

    initPixi();
  }, [initializeGame, setPixiApp]);

  return (
    <BrowserRouter>
      <div className="app-container">
        <Routes>
          <Route path="/" element={<MainMenu />} />
          <Route path="/game" element={<GameScreen />} />
          <Route path="/leaderboard" element={<Leaderboard />} />
          <Route path="/settings" element={<Settings />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
};

export default App;
