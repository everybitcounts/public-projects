import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Application } from 'pixi.js';

// Types
interface PlayerStats {
  highScore: number;
  totalGamesPlayed: number;
  totalEnemiesDefeated: number;
  totalPlayTime: number;
  maxWaveReached: number;
}

interface ShipConfig {
  id: string;
  name: string;
  speed: number;
  fireRate: number;
  health: number;
  specialAbility: string;
  unlocked: boolean;
  price?: number;
}

interface GameState {
  // PixiJS Application reference
  pixiApp: Application | null;
  
  // Game state
  isPlaying: boolean;
  isPaused: boolean;
  currentScore: number;
  currentWave: number;
  lives: number;
  
  // Player data
  playerStats: PlayerStats;
  selectedShip: string;
  unlockedShips: string[];
  
  // Settings
  soundEnabled: boolean;
  musicEnabled: boolean;
  hapticEnabled: boolean;
  
  // Actions
  setPixiApp: (app: Application) => void;
  initializeGame: () => Promise<void>;
  startGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  endGame: () => void;
  addScore: (points: number) => void;
  nextWave: () => void;
  loseLife: () => void;
  selectShip: (shipId: string) => void;
  unlockShip: (shipId: string) => void;
  toggleSound: () => void;
  toggleMusic: () => void;
  toggleHaptic: () => void;
  reset: () => void;
}

// Default ships configuration
const DEFAULT_SHIPS: ShipConfig[] = [
  {
    id: 'viper-mk1',
    name: 'Viper MK-I',
    speed: 5,
    fireRate: 3,
    health: 100,
    specialAbility: 'Burst Fire',
    unlocked: true,
  },
  {
    id: 'viper-mk2',
    name: 'Viper MK-II',
    speed: 6,
    fireRate: 4,
    health: 80,
    specialAbility: 'Shield Dash',
    unlocked: false,
    price: 500,
  },
  {
    id: 'quantum-striker',
    name: 'Quantum Striker',
    speed: 7,
    fireRate: 5,
    health: 60,
    specialAbility: 'Time Warp',
    unlocked: false,
    price: 1500,
  },
  {
    id: 'nebula-guardian',
    name: 'Nebula Guardian',
    speed: 4,
    fireRate: 2,
    health: 150,
    specialAbility: 'Energy Absorb',
    unlocked: false,
    price: 2000,
  },
];

const initialState = {
  pixiApp: null,
  isPlaying: false,
  isPaused: false,
  currentScore: 0,
  currentWave: 1,
  lives: 3,
  playerStats: {
    highScore: 0,
    totalGamesPlayed: 0,
    totalEnemiesDefeated: 0,
    totalPlayTime: 0,
    maxWaveReached: 1,
  },
  selectedShip: 'viper-mk1',
  unlockedShips: ['viper-mk1'],
  soundEnabled: true,
  musicEnabled: true,
  hapticEnabled: true,
};

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialState,

      setPixiApp: (app) => set({ pixiApp: app }),

      initializeGame: async () => {
        // Load saved data, preload assets, etc.
        console.log('Game initialized');
      },

      startGame: () => {
        set({
          isPlaying: true,
          isPaused: false,
          currentScore: 0,
          currentWave: 1,
          lives: 3,
        });
        set((state) => ({
          playerStats: {
            ...state.playerStats,
            totalGamesPlayed: state.playerStats.totalGamesPlayed + 1,
          },
        }));
      },

      pauseGame: () => set({ isPaused: true }),

      resumeGame: () => set({ isPaused: false }),

      endGame: () => {
        const state = get();
        const newHighScore = Math.max(state.currentScore, state.playerStats.highScore);
        const newMaxWave = Math.max(state.currentWave, state.playerStats.maxWaveReached);

        set({
          isPlaying: false,
          isPaused: false,
          playerStats: {
            ...state.playerStats,
            highScore: newHighScore,
            maxWaveReached: newMaxWave,
          },
        });
      },

      addScore: (points) => {
        set((state) => ({
          currentScore: state.currentScore + points,
          playerStats: {
            ...state.playerStats,
            totalEnemiesDefeated: state.playerStats.totalEnemiesDefeated + 1,
          },
        }));
      },

      nextWave: () => {
        set((state) => ({
          currentWave: state.currentWave + 1,
        }));
      },

      loseLife: () => {
        const state = get();
        if (state.lives <= 1) {
          get().endGame();
        } else {
          set({ lives: state.lives - 1 });
        }
      },

      selectShip: (shipId) => {
        const state = get();
        if (state.unlockedShips.includes(shipId)) {
          set({ selectedShip: shipId });
        }
      },

      unlockShip: (shipId) => {
        set((state) => ({
          unlockedShips: [...state.unlockedShips, shipId],
        }));
      },

      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
      toggleMusic: () => set((state) => ({ musicEnabled: !state.musicEnabled })),
      toggleHaptic: () => set((state) => ({ hapticEnabled: !state.hapticEnabled })),

      reset: () => set(initialState),
    }),
    {
      name: 'quantum-viper-storage',
      partialize: (state) => ({
        playerStats: state.playerStats,
        selectedShip: state.selectedShip,
        unlockedShips: state.unlockedShips,
        soundEnabled: state.soundEnabled,
        musicEnabled: state.musicEnabled,
        hapticEnabled: state.hapticEnabled,
      }),
    }
  )
);

export { DEFAULT_SHIPS };
export type { ShipConfig, PlayerStats };
