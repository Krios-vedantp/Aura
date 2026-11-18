import { prisma } from '../lib/prisma';

export interface ActivityEventDTO {
  id: string;
  type: 'KUDOS' | 'TASK_COMPLETED' | 'STORE_REDEMPTION' | 'AURA_AWARDED';
  actor: {
    id: string;
    name: string;
    avatarUrl: string | null;
  };
  target: string | null;
  description: string;
  timestamp: string; // ISO string
}

export class ActivityService {
  /**
   * Aggregates real, verified application events across Kudos, Task completions,
   * and Store redemptions.
   * Never fabricates fake or placeholder activity.
   */
  static async getRecentActivity(limit = 10): Promise<ActivityEventDTO[]> {
    const fetchLimit = Math.min(Math.max(limit, 1), 50);

    const [recentKudos, approvedTasks, recentRedemptions] = await Promise.all([
      // 1. Kudos events
      prisma.kudos.findMany({
        take: fetchLimit,
        orderBy: { createdAt: 'desc' },
        include: {
          sender: { select: { id: true, name: true, avatarUrl: true, status: true } },
          receiver: { select: { id: true, name: true, status: true } },
        },
      }),

      // 2. Approved Task events
      prisma.taskReview.findMany({
        where: { status: 'APPROVED' },
        take: fetchLimit,
        orderBy: { reviewedAt: 'desc' },
        include: {
          submission: {
            include: {
              assignment: {
                include: {
                  user: { select: { id: true, name: true, avatarUrl: true, status: true } },
                  task: { select: { id: true, title: true, baseAura: true } },
                },
              },
            },
          },
        },
      }),

      // 3. Store redemption events
      prisma.redemption.findMany({
        take: fetchLimit,
        orderBy: { redeemedAt: 'desc' },
        include: {
          user: { select: { id: true, name: true, avatarUrl: true, status: true } },
          storeItem: { select: { id: true, name: true } },
        },
      }),
    ]);

    const events: ActivityEventDTO[] = [];

    // Map Kudos
    for (const k of recentKudos) {
      if (!k.sender) continue;
      const receiverName = k.receiver?.name || 'a teammate';
      events.push({
        id: `kudos-${k.id}`,
        type: 'KUDOS',
        actor: {
          id: k.sender.id,
          name: k.sender.name || 'Teammate',
          avatarUrl: k.sender.avatarUrl,
        },
        target: receiverName,
        description: `sent Kudos to ${receiverName}`,
        timestamp: k.createdAt.toISOString(),
      });
    }

    // Map Approved Tasks
    for (const r of approvedTasks) {
      const user = r.submission?.assignment?.user;
      const task = r.submission?.assignment?.task;
      if (!user || !task) continue;

      events.push({
        id: `task-${r.id}`,
        type: 'TASK_COMPLETED',
        actor: {
          id: user.id,
          name: user.name || 'Teammate',
          avatarUrl: user.avatarUrl,
        },
        target: task.title,
        description: `completed "${task.title}" (+${task.baseAura} Aura)`,
        timestamp: r.reviewedAt.toISOString(),
      });
    }

    // Map Store Redemptions
    for (const red of recentRedemptions) {
      if (!red.user || !red.storeItem) continue;
      events.push({
        id: `redemption-${red.id}`,
        type: 'STORE_REDEMPTION',
        actor: {
          id: red.user.id,
          name: red.user.name || 'Teammate',
          avatarUrl: red.user.avatarUrl,
        },
        target: red.storeItem.name,
        description: `redeemed reward: ${red.storeItem.name}`,
        timestamp: red.redeemedAt.toISOString(),
      });
    }

    // Sort descending by real timestamp
    events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return events.slice(0, fetchLimit);
  }
}
