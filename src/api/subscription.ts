import axios, { AxiosInstance } from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

class SubscriptionAPI {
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

  async getSubscription() {
    const response = await this.api.get('/subscription');
    return response.data.data;
  }

  async createCheckoutSession(tier: 'pro' | 'enterprise') {
    const response = await this.api.post('/subscription/checkout', {
      tier,
    });
    return response.data.data;
  }

  async cancelSubscription() {
    const response = await this.api.post('/subscription/cancel');
    return response.data.data;
  }

  async getUsage() {
    const response = await this.api.get('/subscription/usage');
    return response.data.data;
  }
}

export const subscriptionAPI = new SubscriptionAPI();
