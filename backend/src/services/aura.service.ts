import { prisma } from '../lib/prisma';
import { ValidationError, ApplicationError } from '../lib/errors';
import { AuditService } from './audit.service';

/**
 * AuraService
 * 
 * Enforces the core constraint: Aura is a financial-like append-only ledger.
 * We never store a hardcoded `currentAuraBalance` column. 
 * Instead, we dynamically aggregate it.
 */
export class AuraService {
  
  /**
   * Calculates a user's total available Aura points by summing all transactions (awards minus redemptions).
   */
  static async getAvailableAura(userId: string): Promise<number> {
    if (!userId) throw new ValidationError('User ID is required');

    const result = await prisma.auraTransaction.aggregate({
      where: { userId },
      _sum: { amount: true }
    });

    return result._sum.amount || 0;
  }

  /**
   * Calculates a user's cumulative Aura points earned across all positive awards and tasks.
   */
  static async getCumulativeAura(userId: string): Promise<number> {
    if (!userId) throw new ValidationError('User ID is required');

    const result = await prisma.auraTransaction.aggregate({
      where: {
        userId,
        amount: { gt: 0 }
      },
      _sum: { amount: true }
    });

    return result._sum.amount || 0;
  }

  /**
   * Appends a new transaction to the ledger.
   * If the transaction is negative (e.g. store redemption), verifies sufficient funds.
   */
  static async addTransaction(data: {
    userId: string;
    type: string;
    amount: number;
    sourceType?: string;
    sourceId?: string;
    description?: string;
  }) {
    if (!data.userId || !data.type || data.amount === undefined) {
      throw new ValidationError('Invalid transaction payload');
    }

    if (data.amount < 0) {
      // Validate sufficient balance for negative transactions
      const currentBalance = await this.getAvailableAura(data.userId);
      if (currentBalance + data.amount < 0) {
        throw new ApplicationError('Insufficient Aura balance', 400, 'INSUFFICIENT_FUNDS');
      }
    }

    const transaction = await prisma.auraTransaction.create({
      data: {
        userId: data.userId,
        type: data.type,
        amount: data.amount,
        sourceType: data.sourceType,
        sourceId: data.sourceId,
        description: data.description,
      }
    });

    await AuditService.log({
      action: 'AURA_TRANSACTION_CREATED',
      entityType: 'AuraTransaction',
      entityId: transaction.id,
      metadata: {
        userId: data.userId,
        type: data.type,
        amount: data.amount,
        sourceType: data.sourceType,
      },
    });

    return transaction;
  }

  /**
   * Retrieves the transaction history.
   * If userId is provided, retrieves only their history.
   */
  static async getHistory(userId?: string) {
    return await prisma.auraTransaction.findMany({
      where: userId ? { userId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, email: true } } }
    });
  }

  /**
   * Calculates the monthly leaderboard across all active users based on their positive Aura earned
   * within the given calendar month.
   * Defaults to the current calendar month/year if not specified.
   * Automatically resets and recalculates for every new month (e.g., Dec 1 starts fresh from 0).
   * No minimum points threshold is enforced: highest points in that month takes Rank #1.
   */
  static async getLeaderboard(month?: number, year?: number) {
    const now = new Date();
    const targetYear = year !== undefined && !isNaN(year) ? Number(year) : now.getUTCFullYear();
    
    // month can be passed as 1-12 (e.g. 11 for Nov) or 0-11
    let targetMonth: number;
    if (month !== undefined && !isNaN(month)) {
      targetMonth = Number(month) >= 1 && Number(month) <= 12 ? Number(month) - 1 : Number(month);
    } else {
      targetMonth = now.getUTCMonth();
    }

    const startOfMonth = new Date(Date.UTC(targetYear, targetMonth, 1, 0, 0, 0, 0));
    const endOfMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 1, 0, 0, 0, 0));

    const users = await prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        email: true,
        avatarUrl: true,
      },
    });

    const realUsers = users.filter(
      (u) => !u.email.startsWith('INVALID') && !u.email.startsWith('NO-EMAIL')
    );

    // Sum positive transactions (earned points) strictly within this month's window
    const aggregates = await prisma.auraTransaction.groupBy({
      by: ['userId'],
      where: {
        amount: { gt: 0 },
        createdAt: {
          gte: startOfMonth,
          lt: endOfMonth,
        },
      },
      _sum: {
        amount: true,
      },
    });

    const pointsMap = new Map<string, number>();
    for (const agg of aggregates) {
      pointsMap.set(agg.userId, agg._sum.amount || 0);
    }

    const leaderboard = realUsers.map((u) => {
      const points = pointsMap.get(u.id) || 0;
      return {
        id: u.id,
        name: u.name || u.email.split('@')[0],
        email: u.email,
        avatarUrl: u.avatarUrl,
        points,
      };
    });

    leaderboard.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));

    return leaderboard.map((item, index) => ({
      ...item,
      rank: index + 1,
    }));
  }

}
