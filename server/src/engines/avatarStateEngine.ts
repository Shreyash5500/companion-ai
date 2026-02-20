/**
 * Avatar State Engine
 * Manages real-time avatar emotion, activity, and mode transitions
 * Emits state changes to WebSocket clients in real-time
 */

import { logger } from '../config/logger';

export type AvatarMode = 'companion' | 'productivity' | 'chat';
export type AvatarEmotion = 'neutral' | 'happy' | 'sad' | 'focused' | 'excited';
export type AvatarActivity = 'idle' | 'thinking' | 'speaking' | 'listening';

export interface AvatarState {
  mode: AvatarMode;
  emotion: AvatarEmotion;
  activity: AvatarActivity;
  lookAt?: { x: number; y: number; z: number };
}

export class AvatarStateEngine {
  private currentState: AvatarState;
  private stateHistory: AvatarState[] = [];
  private emotionMap: Map<string, AvatarEmotion> = new Map();
  private readonly MAX_HISTORY = 50;

  constructor(initialMode: AvatarMode = 'companion') {
    this.currentState = {
      mode: initialMode,
      emotion: 'neutral',
      activity: 'idle',
      lookAt: { x: 0, y: 0, z: 0 },
    };
    this.stateHistory.push({ ...this.currentState });
    this.initializeEmotionMap();
  }

  /**
   * Initialize emotion detection keywords
   */
  private initializeEmotionMap(): void {
    // Keywords that trigger specific emotions
    const emotionKeywords = {
      happy: ['great', 'wonderful', 'fantastic', 'love', 'amazing', 'awesome', 'fun', 'excited', 'joy'],
      sad: ['sad', 'sorry', 'unfortunate', 'difficult', 'struggle', 'lonely', 'hard', 'lost'],
      focused: ['analyze', 'think', 'concentrate', 'focus', 'understand', 'learn', 'code', 'technical'],
      excited: ['wow', 'incredible', 'amazing', 'can\'t wait', 'let\'s', 'momentum', 'building'],
    };

    Object.entries(emotionKeywords).forEach(([emotion, keywords]) => {
      keywords.forEach((keyword) => {
        this.emotionMap.set(keyword.toLowerCase(), emotion as AvatarEmotion);
      });
    });
  }

  /**
   * Transition to thinking state (when LLM starts)
   */
  public setThinking(): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      activity: 'thinking',
      emotion: 'focused',
    });
  }

  /**
   * Transition to speaking state (when TTS starts)
   */
  public setSpeaking(): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      activity: 'speaking',
    });
  }

  /**
   * Transition to listening state (when waiting for user input)
   */
  public setListening(): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      activity: 'listening',
    });
  }

  /**
   * Return to idle state (when conversation ends)
   */
  public setIdle(): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      activity: 'idle',
      emotion: 'neutral',
    });
  }

  /**
   * Infer emotion from LLM response text
   */
  public inferEmotion(text: string): AvatarEmotion {
    const lowerText = text.toLowerCase();
    const emotions = new Map<AvatarEmotion, number>();

    // Count emotion keyword occurrences
    this.emotionMap.forEach((emotion, keyword) => {
      if (lowerText.includes(keyword)) {
        emotions.set(emotion, (emotions.get(emotion) || 0) + 1);
      }
    });

    // Return the most frequently detected emotion
    if (emotions.size > 0) {
      const [topEmotion] = [...emotions.entries()].sort((a, b) => b[1] - a[1])[0];
      return topEmotion;
    }

    return 'neutral';
  }

  /**
   * Update emotion based on response content
   */
  public updateEmotionFromResponse(responseText: string): AvatarState {
    const newEmotion = this.inferEmotion(responseText);
    return this.transitionTo({
      ...this.currentState,
      emotion: newEmotion,
    });
  }

  /**
   * Transition avatar to new state
   */
  private transitionTo(newState: AvatarState): AvatarState {
    // Only log if state actually changed
    if (JSON.stringify(this.currentState) !== JSON.stringify(newState)) {
      logger.debug('Avatar state transition', {
        from: this.currentState,
        to: newState,
      });

      this.currentState = newState;
      this.stateHistory.push({ ...newState });

      // Limit history to prevent memory leak
      if (this.stateHistory.length > this.MAX_HISTORY) {
        this.stateHistory.shift();
      }
    }

    return { ...this.currentState };
  }

  /**
   * Get current state
   */
  public getState(): AvatarState {
    return { ...this.currentState };
  }

  /**
   * Get state history
   */
  public getHistory(limit: number = 10): AvatarState[] {
    return this.stateHistory.slice(-limit);
  }

  /**
   * Reset to initial state
   */
  public reset(): AvatarState {
    this.stateHistory = [];
    this.currentState = {
      mode: 'companion',
      emotion: 'neutral',
      activity: 'idle',
      lookAt: { x: 0, y: 0, z: 0 },
    };
    this.stateHistory.push({ ...this.currentState });
    return { ...this.currentState };
  }

  /**
   * Change conversation mode
   */
  public setMode(mode: AvatarMode): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      mode,
    });
  }

  /**
   * Update look-at point (for avatar gaze)
   */
  public setLookAt(x: number, y: number, z: number): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      lookAt: { x, y, z },
    });
  }

  /**
   * Map LLM response to avatar emotion (legacy support)
   */
  mapResponseToEmotion(responseText: string): AvatarEmotion {
    return this.inferEmotion(responseText);
  }

  /**
   * Update avatar state (legacy support)
   */
  updateState(newState: Partial<AvatarState>): AvatarState {
    return this.transitionTo({
      ...this.currentState,
      ...newState,
    });
  }
}

export const avatarStateEngine = new AvatarStateEngine();

