import axios, { AxiosResponse } from 'axios';
import { config } from '../config/env';
import { logger } from '../config/logger';

interface LLMMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface LLMResponse {
  content: string;
  tokens: number;
  model: string;
}

export class LLMService {
  private apiKey: string;
  private model: string;

  constructor(apiKey: string = config.llm.openaiKey, model: string = config.llm.model) {
    this.apiKey = apiKey;
    this.model = model;
  }

  /**
   * Send message to LLM (non-streaming)
   */
  async chat(messages: LLMMessage[]): Promise<LLMResponse> {
    try {
      const response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: this.model,
          messages,
          temperature: 0.7,
          max_tokens: 1000,
          top_p: 0.9,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      );

      const content = response.data.choices[0]?.message?.content || '';
      const tokens = response.data.usage?.total_tokens || 0;

      logger.debug('LLM response received', { tokens, model: this.model });

      return {
        content,
        tokens,
        model: this.model,
      };
    } catch (error) {
      logger.error('LLM API error', { error, model: this.model });
      throw error;
    }
  }

  /**
   * Stream response from LLM with abort support
   * Yields tokens one-by-one for real-time processing
   */
  async *streamChat(
    messages: LLMMessage[],
    signal?: AbortSignal
  ): AsyncGenerator<string, void, unknown> {
    let response: AxiosResponse | null = null;

    try {
      response = await axios.post(
        'https://api.openai.com/v1/chat/completions',
        {
          model: this.model,
          messages,
          stream: true,
          temperature: 0.7,
          max_tokens: 2000,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          responseType: 'stream',
          signal: signal, // Pass abort signal to axios
        }
      );

      // Process streaming response
      for await (const line of response.data) {
        // Check if abort was requested
        if (signal?.aborted) {
          logger.debug('LLM stream aborted by signal');
          break;
        }

        const text = line.toString();

        // Skip empty lines and [DONE] marker
        if (!text.startsWith('data: ') || text === 'data: [DONE]') {
          continue;
        }

        try {
          const json = JSON.parse(text.slice(6));
          const content = json.choices?.[0]?.delta?.content || '';

          // Yield token immediately (even empty tokens track position)
          if (content) {
            yield content;
          }
        } catch {
          // Skip JSON parsing errors silently
        }
      }

      logger.debug('LLM stream completed successfully', { model: this.model });
    } catch (error: any) {
      // Skip abort errors as they're expected
      if (error.code !== 'ERR_CANCELLED') {
        logger.error('LLM streaming error', { error: error.message, model: this.model });
        throw error;
      }
    }
  }

  /**
   * Generate embedding for semantic search
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await axios.post(
        'https://api.openai.com/v1/embeddings',
        {
          model: 'text-embedding-3-small',
          input: text,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return response.data.data[0].embedding;
    } catch (error) {
      logger.error('Embedding generation failed', { error });
      throw error;
    }
  }
}

export const llmService = new LLMService();
