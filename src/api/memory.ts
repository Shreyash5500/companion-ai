import axios, { AxiosInstance } from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

class MemoryAPI {
  private api: AxiosInstance;

  constructor() {
    this.api = axios.create({
      baseURL: API_URL,
      timeout: 10000,
    });

    this.api.interceptors.request.use((config) => {
      const token = localStorage.getItem('accessToken');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });
  }

  async getMemories(limit = 20, offset = 0) {
    const response = await this.api.get('/memory', {
      params: { limit, offset },
    });
    return response.data.data;
  }

  async createMemory(content: string, metadata?: Record<string, unknown>) {
    const response = await this.api.post('/memory', {
      content,
      metadata,
    });
    return response.data.data;
  }

  async deleteMemory(id: string) {
    const response = await this.api.delete(`/memory/${id}`);
    return response.data.data;
  }

  async searchMemory(query: string) {
    const response = await this.api.get('/memory/search', {
      params: { q: query },
    });
    return response.data.data;
  }
}

export const memoryAPI = new MemoryAPI();
