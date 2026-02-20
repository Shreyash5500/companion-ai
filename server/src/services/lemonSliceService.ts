import axios from 'axios';
import { config } from '../config/env';
import { logger } from '../config/logger';

interface LemonSliceTTSRequest {
  text: string;
  voice?: string; // Nova, Echo, Onyx
  speed?: number; // 0.5 - 2.0
}

interface LemonSliceTTSResponse {
  audioUrl: string;
  duration: number;
  phonemes: Array<{ time: number; phoneme: string }>;
}

export class LemonSliceService {
  private apiKey: string;
  private apiUrl: string;

  constructor(apiKey: string = config.lemonslice.apiKey, apiUrl: string = config.lemonslice.apiUrl) {
    this.apiKey = apiKey;
    this.apiUrl = apiUrl;
  }

  /**
   * Generate TTS audio and get phoneme lip-sync data
   */
  async generateSpeech(request: LemonSliceTTSRequest): Promise<LemonSliceTTSResponse> {
    try {
      const response = await axios.post<LemonSliceTTSResponse>(
        `${this.apiUrl}/v1/tts/stream`,
        {
          text: request.text,
          voice: request.voice || 'Nova',
          speed: request.speed || 1.0,
          includePhonemes: true,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      );

      logger.info('LemonSlice TTS generated', {
        duration: response.data.duration,
        phonemeCount: response.data.phonemes.length,
      });

      return response.data;
    } catch (error) {
      logger.error('LemonSlice TTS generation failed', { error });
      throw error;
    }
  }

  /**
   * Stream TTS audio in real-time with abort support
   * Yields audio chunks as they arrive for streaming playback
   */
  async *streamSpeech(
    request: LemonSliceTTSRequest,
    signal?: AbortSignal
  ): AsyncGenerator<Uint8Array, void, unknown> {
    try {
      const response = await axios.post(
        `${this.apiUrl}/v1/tts/stream`,
        {
          text: request.text,
          voice: request.voice || 'Nova',
          speed: request.speed || 1.0,
          stream: true,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
          signal: signal, // Pass abort signal
        }
      );

      for await (const chunk of response.data) {
        // Check if abort was requested
        if (signal?.aborted) {
          logger.debug('TTS stream aborted by signal');
          break;
        }

        yield chunk as Uint8Array;
      }

      logger.debug('TTS streaming completed successfully');
    } catch (error: any) {
      // Skip abort errors as they're expected
      if (error.code !== 'ERR_CANCELLED') {
        logger.error('LemonSlice streaming failed', { error: error.message });
        throw error;
      }
    }
  }

  /**
   * Get available voices
   */
  async getAvailableVoices(): Promise<string[]> {
    try {
      const response = await axios.get<{ voices: string[] }>(
        `${this.apiUrl}/v1/voices`,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
          },
        }
      );

      return response.data.voices;
    } catch (error) {
      logger.error('Failed to fetch available voices', { error });
      return ['Nova', 'Echo', 'Onyx']; // Fallback
    }
  }

  /**
   * Process phoneme data for avatar lip-sync
   */
  processPhonemesForLipSync(
    phonemes: Array<{ time: number; phoneme: string }>
  ): Array<{ time: number; morphTarget: string; weight: number }> {
    return phonemes.map((item) => {
      const morphTarget = this.phonemeToMorphTarget(item.phoneme);
      return {
        time: item.time,
        morphTarget,
        weight: 1.0,
      };
    });
  }

  /**
   * Map phoneme to 3D avatar morph target for lip-sync
   */
  private phonemeToMorphTarget(phoneme: string): string {
    const morphMap: Record<string, string> = {
      // Vowels
      'a': 'Jaw_Down',
      'e': 'Mouth_Width',
      'i': 'Mouth_Width',
      'o': 'Jaw_Down',
      'u': 'Mouth_Pucker',
      // Consonants
      'p': 'Mouth_Pucker',
      'b': 'Mouth_Pucker',
      'm': 'Mouth_Pucker',
      'f': 'Mouth_Funnel',
      'v': 'Mouth_Funnel',
      't': 'Tongue_Up',
      'd': 'Tongue_Up',
      'n': 'Tongue_Up',
      's': 'Mouth_Width',
      'z': 'Mouth_Width',
      'r': 'Mouth_Pucker',
      'l': 'Tongue_Up',
    };

    return morphMap[phoneme.toLowerCase()] || 'Jaw_Down';
  }
}

export const lemonSliceService = new LemonSliceService();
