import { Application, Container, Sprite, Ticker } from 'pixi.js';
import { EntityManager } from './entities/EntityManager';
import { CollisionSystem } from './systems/CollisionSystem';
import { SpawnSystem } from './systems/SpawnSystem';
import { InputManager } from './managers/InputManager';
import { ParticleManager } from './managers/ParticleManager';
import { AudioManager } from './managers/AudioManager';

interface GameEngineConfig {
  app: Application;
  onScoreUpdate: (points: number) => void;
  onWaveComplete: () => void;
  onPlayerDeath: () => void;
  onGameOver: () => void;
}

export class GameEngine {
  private app: Application;
  private gameContainer: Container;
  private entityManager: EntityManager;
  private collisionSystem: CollisionSystem;
  private spawnSystem: SpawnSystem;
  private inputManager: InputManager;
  private particleManager: ParticleManager;
  
  private isRunning: boolean = false;
  private isPaused: boolean = false;
  private currentWave: number = 1;
  private waveTimer: number = 0;
  
  private callbacks: {
    onScoreUpdate: (points: number) => void;
    onWaveComplete: () => void;
    onPlayerDeath: () => void;
    onGameOver: () => void;
  };

  constructor(config: GameEngineConfig) {
    this.app = config.app;
    this.callbacks = {
      onScoreUpdate: config.onScoreUpdate,
      onWaveComplete: config.onWaveComplete,
      onPlayerDeath: config.onPlayerDeath,
      onGameOver: config.onGameOver,
    };

    // Create game container
    this.gameContainer = new Container();
    this.app.stage.addChild(this.gameContainer);

    // Initialize systems
    this.entityManager = new EntityManager(this.gameContainer);
    this.collisionSystem = new CollisionSystem(this.entityManager);
    this.spawnSystem = new SpawnSystem(this.entityManager);
    this.inputManager = new InputManager(this.app.canvas as HTMLCanvasElement);
    this.particleManager = new ParticleManager(this.gameContainer);

    // Set up collision callbacks
    this.collisionSystem.onEnemyDestroyed = (enemy) => {
      this.callbacks.onScoreUpdate(enemy.scoreValue);
      this.particleManager.createExplosion(enemy.x, enemy.y, 'enemy');
      AudioManager.play('explosion');
    };

    this.collisionSystem.onPlayerHit = () => {
      this.callbacks.onPlayerDeath();
      this.particleManager.createExplosion(
        this.entityManager.player.x,
        this.entityManager.player.y,
        'player'
      );
      AudioManager.play('player_hit');
    };

    this.collisionSystem.onPowerUpCollected = (powerUp) => {
      this.entityManager.player.applyPowerUp(powerUp);
      AudioManager.play('powerup');
    };
  }

  start(): void {
    if (this.isRunning) return;

    this.isRunning = true;
    this.isPaused = false;
    this.currentWave = 1;
    this.waveTimer = 0;

    // Reset all entities
    this.entityManager.reset();
    this.entityManager.spawnPlayer();

    // Start the game loop
    this.app.ticker.add(this.gameLoop, this);

    // Start background music
    AudioManager.playMusic('game_theme');
  }

  pause(): void {
    this.isPaused = true;
    AudioManager.pauseMusic();
  }

  resume(): void {
    this.isPaused = false;
    AudioManager.resumeMusic();
  }

  stop(): void {
    this.isRunning = false;
    this.app.ticker.remove(this.gameLoop, this);
    this.entityManager.reset();
    AudioManager.stopMusic();
  }

  private gameLoop = (ticker: Ticker): void => {
    if (!this.isRunning || this.isPaused) return;

    const deltaTime = ticker.deltaMS / 1000; // Convert to seconds

    // Update input
    const input = this.inputManager.getInput();
    
    // Update player based on input
    this.entityManager.player.update(deltaTime, input);

    // Handle player shooting
    if (input.fire) {
      this.entityManager.playerShoot();
      AudioManager.play('laser');
    }

    // Update all entities
    this.entityManager.update(deltaTime);

    // Check collisions
    this.collisionSystem.check();

    // Update particles
    this.particleManager.update(deltaTime);

    // Wave management
    this.updateWave(deltaTime);

    // Spawn enemies based on wave
    this.spawnSystem.update(deltaTime, this.currentWave);
  };

  private updateWave(deltaTime: number): void {
    // Check if wave is complete
    if (this.spawnSystem.isWaveComplete() && this.entityManager.getEnemyCount() === 0) {
      this.waveTimer += deltaTime;

      // 3 second delay between waves
      if (this.waveTimer >= 3) {
        this.currentWave++;
        this.waveTimer = 0;
        this.spawnSystem.startWave(this.currentWave);
        this.callbacks.onWaveComplete();
        AudioManager.play('wave_complete');
      }
    }
  }

  getState(): { wave: number; enemies: number } {
    return {
      wave: this.currentWave,
      enemies: this.entityManager.getEnemyCount(),
    };
  }

  destroy(): void {
    this.stop();
    this.inputManager.destroy();
    this.gameContainer.destroy({ children: true });
  }
}

export default GameEngine;
