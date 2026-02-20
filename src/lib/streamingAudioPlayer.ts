/**
 * Real-time Streaming Audio Player
 * Handles progressive audio playback from WebSocket chunks
 * Supports interruption and buffer management
 */

export class StreamingAudioPlayer {
  private audioContext: AudioContext | null = null;
  private sourceNode: AudioBufferSourceNode | null = null;
  private audioBuffer: AudioBuffer | null = null;
  private audioData: Float32Array[] = [];
  private isPlaying = false;
  private isPaused = false;
  private startTime = 0;
  private pauseTime = 0;
  private sampleRate = 24000; // Default sample rate (adjust based on API)

  // Callbacks
  private onPlaybackStart: (() => void) | null = null;
  private onPlaybackEnd: (() => void) | null = null;
  private onError: ((error: string) => void) | null = null;

  constructor() {
    // Initialize Audio Context on first use
    if (typeof window !== 'undefined' && !this.audioContext) {
      try {
        const AudioContextClass = (window as any).AudioContext || (window as any).webkitAudioContext;
        this.audioContext = new AudioContextClass();
      } catch {
        console.warn('AudioContext not available');
      }
    }
  }

  /**
   * Add audio chunk to buffer
   */
  public addAudioChunk(chunk: Uint8Array): void {
    if (!this.audioContext) {
      this.onError?.('AudioContext not available');
      return;
    }

    try {
      // Convert byte array to Float32Array
      const float32Data = this.decodeAudioChunk(chunk);

      // Store for playback
      this.audioData.push(float32Data);

      // If not playing, start playback
      if (!this.isPlaying) {
        this.playBufferedAudio();
      }
    } catch (error) {
      console.error('Error processing audio chunk:', error);
      this.onError?.('Failed to process audio chunk');
    }
  }

  /**
   * Decode audio chunk (assumes PCM audio)
   */
  private decodeAudioChunk(chunk: Uint8Array): Float32Array {
    // Handle different audio formats
    const float32Array = new Float32Array(chunk.length / 2);

    for (let i = 0; i < float32Array.length; i++) {
      // Convert 16-bit PCM to float32
      const index = i * 2;
      const int16 =
        (chunk[index + 1] << 8) | chunk[index];
      float32Array[i] = int16 < 0x8000
        ? int16 / 0x8000
        : (int16 - 0x10000) / 0x8000;
    }

    return float32Array;
  }

  /**
   * Play buffered audio progressively
   */
  private async playBufferedAudio(): Promise<void> {
    if (!this.audioContext || this.isPlaying) {
      return;
    }

    this.isPlaying = true;
    this.onPlaybackStart?.();

    try {
      // Continuously play accumulated chunks
      while (this.audioData.length > 0 || this.isPlaying) {
        if (this.audioData.length === 0) {
          // Wait for more data
          await this.sleep(100);
          continue;
        }

        // Get next chunk
        const chunk = this.audioData.shift();
        if (!chunk) continue;

        // Create audio buffer from chunk
        const audioBuffer = this.audioContext.createBuffer(
          1, // mono
          chunk.length,
          this.sampleRate
        );

        audioBuffer.getChannelData(0).set(chunk);

        // Play chunk
        await this.playAudioBuffer(audioBuffer);
      }

      this.isPlaying = false;
      this.onPlaybackEnd?.();
    } catch (error) {
      console.error('Playback error:', error);
      this.onError?.('Playback error');
      this.isPlaying = false;
    }
  }

  /**
   * Play audio buffer
   */
  private playAudioBuffer(buffer: AudioBuffer): Promise<void> {
    return new Promise((resolve) => {
      if (!this.audioContext) {
        resolve();
        return;
      }

      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioContext.destination);

      source.onended = () => {
        resolve();
      };

      source.start(0);
      this.sourceNode = source;
    });
  }

  /**
   * Pause playback
   */
  public pause(): void {
    if (this.sourceNode) {
      this.sourceNode.stop();
      this.sourceNode = null;
    }
    this.isPaused = true;
    this.isPlaying = false;
  }

  /**
   * Resume playback
   */
  public resume(): void {
    if (this.isPaused) {
      this.isPaused = false;
      this.playBufferedAudio();
    }
  }

  /**
   * Stop playback and clear buffer
   */
  public stop(): void {
    if (this.sourceNode) {
      this.sourceNode.stop();
      this.sourceNode = null;
    }
    this.audioData = [];
    this.isPlaying = false;
    this.isPaused = false;
    this.onPlaybackEnd?.();
  }

  /**
   * Clear audio buffer without stopping
   */
  public clearBuffer(): void {
    this.audioData = [];
  }

  /**
   * Get current buffer size
   */
  public getBufferSize(): number {
    return this.audioData.length;
  }

  /**
   * Check if currently playing
   */
  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Register callbacks
   */
  public onStart(callback: () => void): void {
    this.onPlaybackStart = callback;
  }

  public onEnd(callback: () => void): void {
    this.onPlaybackEnd = callback;
  }

  public onErrorCallback(callback: (error: string) => void): void {
    this.onError = callback;
  }

  /**
   * Helper: Sleep for ms duration
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Cleanup
   */
  public destroy(): void {
    this.stop();
    if (this.audioContext && this.audioContext.state !== 'closed') {
      this.audioContext.close();
    }
    this.audioContext = null;
  }
}
