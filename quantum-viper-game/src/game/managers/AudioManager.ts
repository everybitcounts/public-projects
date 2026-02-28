import { Howl, Howler } from 'howler';

interface SoundConfig {
  src: string[];
  volume?: number;
  loop?: boolean;
  preload?: boolean;
}

const SOUNDS: Record<string, SoundConfig> = {
  // Music
  menu_theme: { src: ['/assets/audio/menu_theme.mp3'], volume: 0.4, loop: true },
  game_theme: { src: ['/assets/audio/game_theme.mp3'], volume: 0.3, loop: true },
  boss_theme: { src: ['/assets/audio/boss_theme.mp3'], volume: 0.4, loop: true },

  // Sound effects
  laser: { src: ['/assets/audio/sfx/laser.mp3'], volume: 0.5 },
  explosion: { src: ['/assets/audio/sfx/explosion.mp3'], volume: 0.6 },
  player_hit: { src: ['/assets/audio/sfx/player_hit.mp3'], volume: 0.7 },
  powerup: { src: ['/assets/audio/sfx/powerup.mp3'], volume: 0.5 },
  wave_complete: { src: ['/assets/audio/sfx/wave_complete.mp3'], volume: 0.6 },
  button_click: { src: ['/assets/audio/sfx/button_click.mp3'], volume: 0.4 },
  menu_select: { src: ['/assets/audio/sfx/menu_select.mp3'], volume: 0.4 },
  game_over: { src: ['/assets/audio/sfx/game_over.mp3'], volume: 0.7 },
  shield_up: { src: ['/assets/audio/sfx/shield_up.mp3'], volume: 0.5 },
  shield_hit: { src: ['/assets/audio/sfx/shield_hit.mp3'], volume: 0.5 },
};

class AudioManagerClass {
  private sounds: Map<string, Howl> = new Map();
  private currentMusic: Howl | null = null;
  private currentMusicKey: string | null = null;
  private soundEnabled: boolean = true;
  private musicEnabled: boolean = true;
  private masterVolume: number = 1.0;

  initialize(): void {
    // Pre-load all sounds
    Object.entries(SOUNDS).forEach(([key, config]) => {
      const howl = new Howl({
        src: config.src,
        volume: config.volume ?? 1.0,
        loop: config.loop ?? false,
        preload: config.preload ?? true,
      });
      this.sounds.set(key, howl);
    });

    // Set initial global volume
    Howler.volume(this.masterVolume);

    console.log('AudioManager: Initialized with', this.sounds.size, 'sounds');
  }

  play(soundKey: string): void {
    if (!this.soundEnabled) return;

    const sound = this.sounds.get(soundKey);
    if (sound) {
      sound.play();
    } else {
      console.warn(`AudioManager: Sound "${soundKey}" not found`);
    }
  }

  playMusic(musicKey: string): void {
    if (!this.musicEnabled) return;

    // Don't restart if already playing
    if (this.currentMusicKey === musicKey && this.currentMusic?.playing()) {
      return;
    }

    // Stop current music
    this.stopMusic();

    const music = this.sounds.get(musicKey);
    if (music) {
      this.currentMusic = music;
      this.currentMusicKey = musicKey;
      music.play();
    } else {
      console.warn(`AudioManager: Music "${musicKey}" not found`);
    }
  }

  stopMusic(): void {
    if (this.currentMusic) {
      this.currentMusic.stop();
      this.currentMusic = null;
      this.currentMusicKey = null;
    }
  }

  pauseMusic(): void {
    if (this.currentMusic) {
      this.currentMusic.pause();
    }
  }

  resumeMusic(): void {
    if (this.currentMusic && this.musicEnabled) {
      this.currentMusic.play();
    }
  }

  fadeMusic(duration: number = 1000): void {
    if (this.currentMusic) {
      this.currentMusic.fade(this.currentMusic.volume(), 0, duration);
      setTimeout(() => this.stopMusic(), duration);
    }
  }

  setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.pauseMusic();
    } else if (this.currentMusic) {
      this.resumeMusic();
    }
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    Howler.volume(this.masterVolume);
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  // Stop all sounds (for cleanup)
  stopAll(): void {
    Howler.stop();
    this.currentMusic = null;
    this.currentMusicKey = null;
  }

  // Mute/unmute all audio
  mute(): void {
    Howler.mute(true);
  }

  unmute(): void {
    Howler.mute(false);
  }
}

// Singleton export
export const AudioManager = new AudioManagerClass();
export default AudioManager;
