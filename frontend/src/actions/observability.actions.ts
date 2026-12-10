'use server';

import { apiClient } from '@/lib/api-client';

export interface DeliveryQueryParams {
  page?: number;
  limit?: number;
  pageSize?: number;
  status?: string;
  channel?: string;
  notificationType?: string;
  type?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}

export async function getDeliverySummaryAction() {
  return await apiClient.get('/observability/summary');
}

export async function getDeliveriesAction(params: DeliveryQueryParams = {}) {
  const queryParams: Record<string, any> = {
    ...params,
    pageSize: params.pageSize || params.limit || 20,
    type: params.type || params.notificationType,
  };
  delete queryParams.limit;
  delete queryParams.notificationType;
  return await apiClient.get('/observability/deliveries', queryParams);
}

export async function getDeliveryDetailAction(deliveryId: string) {
  return await apiClient.get(`/observability/deliveries/${deliveryId}`);
}

export async function retryDeliveryAction(deliveryId: string) {
  return await apiClient.post(`/observability/deliveries/${deliveryId}/retry`);
}
