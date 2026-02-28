# Quantum Viper - Mobile Space Shooter Game

A high-performance 2D space shooter game built with React, TypeScript, and PixiJS. Features cross-platform deployment to iOS and Android via Capacitor, with real-time leaderboards and in-app purchases.

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Game Engine**: PixiJS 8.x (WebGL/WebGPU rendering)
- **State Management**: Zustand (lightweight, performant)
- **Audio**: Howler.js (cross-browser audio)
- **Animations**: Lottie (vector animations)
- **Mobile**: Capacitor (iOS + Android native builds)
- **Backend**: Supabase (auth, leaderboards, real-time sync)
- **Monetization**: RevenueCat (cross-platform subscriptions/IAP)

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        QUANTUM VIPER                            │
├─────────────────────────────────────────────────────────────────┤
│  PRESENTATION LAYER                                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │ React UI    │  │ Game Canvas │  │ Lottie Animations       │ │
│  │ Components  │  │ (PixiJS)    │  │ (Ship effects, powerups)│ │
│  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│  GAME CORE                                                      │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │ Entity System     │ Physics Engine  │ Input Handler       │ │
│  │ - Player Ship     │ - Collision     │ - Touch/Swipe       │ │
│  │ - Enemies         │ - Movement      │ - Keyboard          │ │
│  │ - Projectiles     │ - Boundaries    │ - Gamepad           │ │
│  │ - Power-ups       │                 │                     │ │
│  └───────────────────────────────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│  STATE & AUDIO                                                  │
│  ┌─────────────────────┐  ┌──────────────────────────────────┐ │
│  │ Zustand Store       │  │ Howler Audio Manager             │ │
│  │ - Game state        │  │ - Background music               │ │
│  │ - Score/Lives       │  │ - SFX (weapons, explosions)      │ │
│  │ - Unlocks/Progress  │  │ - 3D spatial audio               │ │
│  └─────────────────────┘  └──────────────────────────────────┘ │
├─────────────────────────────────────────────────────────────────┤
│  SERVICES LAYER                                                 │
│  ┌───────────────┐  ┌───────────────┐  ┌────────────────────┐  │
│  │ Auth Service  │  │ Leaderboard   │  │ Purchase Service   │  │
│  │ (Supabase)    │  │ (Real-time)   │  │ (RevenueCat)       │  │
│  └───────────────┘  └───────────────┘  └────────────────────┘  │
├─────────────────────────────────────────────────────────────────┤
│  NATIVE LAYER (Capacitor)                                       │
│  ┌─────────────────────────┐  ┌────────────────────────────┐   │
│  │ iOS (Swift/WKWebView)   │  │ Android (Kotlin/WebView)   │   │
│  │ - Push notifications    │  │ - Push notifications       │   │
│  │ - Haptic feedback       │  │ - Haptic feedback          │   │
│  │ - Native sharing        │  │ - Native sharing           │   │
│  └─────────────────────────┘  └────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## Features

### Core Gameplay
- **Fast-paced 2D shooter** with touch-optimized controls
- **Multiple ship types** with unique abilities
- **Boss battles** with complex attack patterns
- **Power-up system** (shields, weapons, speed boosts)
- **Progressive difficulty** with wave-based enemies

### Technical Highlights
- **60 FPS rendering** via PixiJS WebGL/WebGPU
- **Offline-capable** with service worker caching
- **Cross-platform builds** targeting iOS 13+ and Android 8+
- **Real-time leaderboards** with Supabase subscriptions
- **Haptic feedback** integration for mobile devices

### Monetization
- **Premium ships** via one-time purchases
- **Ad-free experience** subscription tier
- **Cosmetic bundles** for ship customization

## Project Structure

```
quantum-viper-game/
├── src/
│   ├── App.tsx              # Root component with routing
│   ├── components/          # React UI components
│   │   ├── GameHUD.tsx     # Score, lives, power-ups display
│   │   ├── MainMenu.tsx    # Title screen and navigation
│   │   ├── Settings.tsx    # Audio, controls, account
│   │   └── Leaderboard.tsx # Global and friends rankings
│   ├── game/
│   │   ├── GameEngine.ts   # Main game loop and rendering
│   │   ├── entities/       # Player, enemies, projectiles
│   │   ├── systems/        # Physics, collision, spawning
│   │   └── managers/       # Audio, input, particles
│   ├── store/
│   │   └── gameStore.ts    # Zustand state management
│   ├── services/
│   │   ├── authService.ts  # Supabase authentication
│   │   ├── scoreService.ts # Leaderboard operations
│   │   └── purchaseService.ts # RevenueCat integration
│   └── types/
│       └── index.ts        # TypeScript interfaces
├── public/
│   ├── assets/
│   │   ├── sprites/        # Ship, enemy, effect textures
│   │   ├── audio/          # Music and sound effects
│   │   └── animations/     # Lottie JSON files
│   └── manifest.json       # PWA configuration
├── ios/                     # Capacitor iOS project
├── android/                # Capacitor Android project
├── capacitor.config.ts     # Native platform configuration
├── vite.config.ts          # Build configuration
└── package.json
```

## Quick Start

### Development
```bash
# Install dependencies
npm install

# Start development server
npm run dev
# Opens at http://localhost:5173

# Run on iOS simulator
npm run ios

# Run on Android emulator
npm run android
```

### Production Build
```bash
# Build web version
npm run build

# Sync to native projects
npx cap sync

# Open in Xcode for iOS release
npx cap open ios

# Open in Android Studio for release
npx cap open android
```

## Configuration

### Supabase Setup
```typescript
// src/services/supabaseClient.ts
import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
);
```

### RevenueCat Setup
```typescript
// src/services/purchaseService.ts
import { Purchases } from '@revenuecat/purchases-capacitor';

await Purchases.configure({
  apiKey: import.meta.env.VITE_REVENUECAT_KEY,
});
```

## Performance Optimizations

| Technique | Implementation | Impact |
|-----------|---------------|--------|
| Object pooling | Reuse bullet/particle objects | -40% GC pauses |
| Texture atlases | Combined sprite sheets | -60% draw calls |
| Spatial hashing | Collision detection grid | O(n) vs O(n²) |
| Web Workers | Off-thread pathfinding | Smooth 60 FPS |
| Asset preloading | Lazy load with priority queue | Fast initial load |

## Database Schema

```sql
-- Supabase tables for leaderboards and user data

CREATE TABLE players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE high_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID REFERENCES players(id),
  score BIGINT NOT NULL,
  wave_reached INT NOT NULL,
  ship_type TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID REFERENCES players(id),
  ship_id TEXT NOT NULL,
  unlocked_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(player_id, ship_id)
);

-- Real-time subscriptions enabled
ALTER PUBLICATION supabase_realtime ADD TABLE high_scores;
```

## Screenshots

[Screenshot placeholders - actual screenshots omitted for portfolio]

| Main Menu | Gameplay | Boss Battle |
|-----------|----------|-------------|
| Title screen with animated ship | Wave defense action | Epic boss encounter |

## Future Enhancements

- [ ] Multiplayer co-op mode (WebRTC)
- [ ] Daily/weekly challenges
- [ ] Replay system with sharing
- [ ] Seasonal events and limited ships

## License

MIT License - see [LICENSE](LICENSE) for details.

---

*Built for the love of classic arcade shooters, modernized for mobile.*
