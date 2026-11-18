'use server';

import { apiClient } from '@/lib/api-client';
import { revalidatePath } from 'next/cache';

export async function getTeamsAction() {
  return await apiClient.get('/teams');
}

export async function createTeamAction(formData: FormData) {
  const name = formData.get('name') as string;
  const description = (formData.get('description') as string) || '';

  const res = await apiClient.post('/teams', { name, description });
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}

export async function updateTeamAction(teamId: string, data: { name?: string; description?: string }) {
  const res = await apiClient.put(`/teams/${teamId}`, data);
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}

export async function deleteTeamAction(teamId: string) {
  const res = await apiClient.delete(`/teams/${teamId}`);
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}

export async function addTeamMemberAction(teamId: string, userId: string, role: string = 'MEMBER') {
  const res = await apiClient.post(`/teams/${teamId}/members`, { userId, role });
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}

export async function removeTeamMemberAction(teamId: string, userId: string) {
  const res = await apiClient.delete(`/teams/${teamId}/members/${userId}`);
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}

export async function joinTeamAction(formData: FormData) {
  const teamId = formData.get('teamId') as string;

  const res = await apiClient.post(`/teams/${teamId}/join`);
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}

export async function getKudosAction() {
  return await apiClient.get('/teams/kudos', { limit: 20 });
}

export async function reactToKudosAction(kudosId: string, emoji: string) {
  return await apiClient.post(`/teams/kudos/${kudosId}/react`, { emoji });
}

export async function sendKudosAction(formData: FormData) {
  const receiverId = formData.get('receiverId') as string;
  const message = formData.get('message') as string;
  const amountStr = formData.get('amount') as string;
  const amount = amountStr ? parseInt(amountStr, 10) : 10;

  const res = await apiClient.post('/teams/kudos', {
    receiverId,
    message,
    amount: Number.isFinite(amount) && amount > 0 ? amount : 10,
  });
  if (res.success) {
    revalidatePath('/');
  }
  return res;
}
