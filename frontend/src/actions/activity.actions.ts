'use server';

import { apiClient } from '@/lib/api-client';

export interface ActivityEvent {
  id: string;
  type: 'KUDOS' | 'TASK_COMPLETED' | 'STORE_REDEMPTION' | 'AURA_AWARDED';
  actor: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  target: string | null;
  description: string;
  timestamp: string;
}

export async function getActivityAction(limit = 10) {
  return await apiClient.get('/aura/activity', { limit });
}
