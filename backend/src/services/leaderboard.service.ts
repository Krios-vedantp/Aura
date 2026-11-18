import { prisma } from '../lib/prisma';
import { ValidationError } from '../lib/errors';

export interface LeaderboardEntryDTO {
  rank: number;
  id: string;
  name: string;
  avatarUrl: string | null;
  points: number;
  timeframe: 'monthly' | 'all-time';
  period: string;
}

export class LeaderboardService {
  /**
   * Generates a privacy-safe leaderboard ranking active users based on their
   * qualifying positive earned Aura.
   *
   * Semantics:
   * - Monthly: Earned points strictly within the specified or current calendar month boundaries (UTC).
   * - All-Time: Cumulative positive earned points across all qualifying earning transactions.
   * - Redemptions (spending) and negative adjustments are excluded from earned totals.
   * - Ordering is deterministic: points DESC, name ASC, id ASC.
   * - Output DTO never exposes private emails, employee IDs, or internal account metadata.
   */
  static async getLeaderboard(options?: {
    timeframe?: 'monthly' | 'all-time';
    month?: number;
    year?: number;
    limit?: number;
  }): Promise<LeaderboardEntryDTO[]> {
    const timeframe: 'monthly' | 'all-time' = options?.timeframe === 'all-time' ? 'all-time' : 'monthly';
    const now = new Date();

    let startOfMonth: Date | undefined;
    let endOfMonth: Date | undefined;
    let periodLabel = 'All Time';

    if (timeframe === 'monthly') {
      const targetYear = options?.year !== undefined && !isNaN(options.year)
        ? Number(options.year)
        : now.getUTCFullYear();

      let targetMonth: number;
      if (options?.month !== undefined && !isNaN(options.month)) {
        targetMonth = Number(options.month) >= 1 && Number(options.month) <= 12
          ? Number(options.month) - 1
          : Number(options.month);
      } else {
        targetMonth = now.getUTCMonth();
      }

      if (targetMonth < 0 || targetMonth > 11) {
        throw new ValidationError('Invalid month: must be between 1 and 12');
      }

      startOfMonth = new Date(Date.UTC(targetYear, targetMonth, 1, 0, 0, 0, 0));
      endOfMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 1, 0, 0, 0, 0));

      periodLabel = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(startOfMonth);
    }

    // 1. Fetch all active users (public display info only)
    const activeUsers = await prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        avatarUrl: true,
      },
    });

    if (activeUsers.length === 0) {
      return [];
    }

    // 2. Aggregate qualifying positive earned points by user
    // Redemptions (type: REDEMPTION, negative amount) and negative adjustments are excluded
    const dateFilter = timeframe === 'monthly' && startOfMonth && endOfMonth
      ? {
          gte: startOfMonth,
          lt: endOfMonth,
        }
      : undefined;

    const aggregates = await prisma.auraTransaction.groupBy({
      by: ['userId'],
      where: {
        amount: { gt: 0 },
        ...(dateFilter ? { createdAt: dateFilter } : {}),
      },
      _sum: {
        amount: true,
      },
    });

    const pointsMap = new Map<string, number>();
    for (const agg of aggregates) {
      pointsMap.set(agg.userId, agg._sum.amount || 0);
    }

    // 3. Map to clean LeaderboardEntryDTO without private fields
    const leaderboardEntries = activeUsers.map((u) => {
      const points = pointsMap.get(u.id) || 0;
      return {
        id: u.id,
        name: u.name || 'Team Member',
        avatarUrl: u.avatarUrl,
        points,
        timeframe,
        period: periodLabel,
      };
    });

    // 4. Deterministic sorting: highest points first, tie-break by name then id
    leaderboardEntries.sort((a, b) => {
      if (b.points !== a.points) {
        return b.points - a.points;
      }
      const nameCompare = a.name.localeCompare(b.name);
      if (nameCompare !== 0) {
        return nameCompare;
      }
      return a.id.localeCompare(b.id);
    });

    // 5. Assign 1-indexed ranks
    const ranked = leaderboardEntries.map((item, index) => ({
      ...item,
      rank: index + 1,
    }));

    if (options?.limit && options.limit > 0) {
      return ranked.slice(0, options.limit);
    }

    return ranked;
  }
}
