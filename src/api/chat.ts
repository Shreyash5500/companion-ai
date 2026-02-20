import axios, { AxiosInstance } from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

class ChatAPI {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: API_URL,
      timeout: 30000,
    });

    // Add token interceptor
    this.api.interceptors.request.use((config) => {
      const token = localStorage.getItem('accessToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });
  }

  async sendMessage(content: string) {
    const response = await this.api.post('/chat/message', {
      content,
    });
    return response.data.data;
  }

  async getMessages(limit = 50, offset = 0) {
    const response = await this.api.get('/chat/messages', {
      params: { limit, offset },
    });
    return response.data.data;
  }

  async searchMemory(query: string) {
    const response = await this.api.get('/chat/search-memory', {
      params: { q: query },
    });
    return response.data.data;
  }

  // Stream response from chat endpoint
  async *streamMessage(content: string): AsyncGenerator<string> {
    try {
      const response = await this.api.post('/chat/message', { content }, {
        responseType: 'stream',
      });

      for await (const chunk of response.data) {
        const text = chunk.toString();
        if (text) {
          yield text;
        }
      }
    } catch (error) {
      console.error('Stream error:', error);
      throw error;
    }
  }
}

export const chatAPI = new ChatAPI();
