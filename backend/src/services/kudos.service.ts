import { prisma } from '../lib/prisma';
import { ValidationError, NotFoundError } from '../lib/errors';
import { AuraService } from './aura.service';
import { NotificationService } from './notification.service';

export const ALLOWED_KUDOS_EMOJIS = ['🔥', '🚀', '❤️', '👏'] as const;
export type KudosEmoji = (typeof ALLOWED_KUDOS_EMOJIS)[number];

export class KudosService {
  /**
   * Sends peer Kudos and awards an Aura bonus to the receiver.
   */
  static async sendKudos(data: { senderId: string; receiverId: string; message: string; amount?: number }) {
    if (!data.senderId || !data.receiverId || !data.message?.trim()) {
      throw new ValidationError('Sender, recipient, and a message are required');
    }

    if (data.senderId === data.receiverId) {
      throw new ValidationError('You cannot send Kudos to yourself');
    }

    const auraAmount = typeof data.amount === 'number' && Number.isFinite(data.amount) && data.amount > 0
      ? Math.min(Math.floor(data.amount), 1000)
      : 10;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Kudos record
      const kudos = await tx.kudos.create({
        data: {
          senderId: data.senderId,
          receiverId: data.receiverId,
          message: data.message.trim(),
        },
        include: {
          sender: { select: { id: true, name: true, email: true } },
          receiver: { select: { id: true, name: true, email: true } },
        }
      });

      // 2. Award Aura to the receiver as social recognition
      await tx.auraTransaction.create({
        data: {
          userId: data.receiverId,
          type: 'KUDOS',
          amount: auraAmount,
          description: `Received Kudos: "${data.message.slice(0, 40)}"`,
          sourceType: 'SOCIAL',
          sourceId: kudos.id,
        }
      });

      return kudos;
    });

    // 3. Notify receiver in real time
    try {
      await NotificationService.dispatch({
        userId: data.receiverId,
        type: 'KUDOS_RECEIVED',
        title: 'Kudos Received! 🌟',
        message: `${result.sender?.name || 'A teammate'} recognized you on the Aura Wall: "${data.message.trim().slice(0, 75)}" (+${auraAmount} Aura)`,
        metadata: { kudosId: result.id, senderId: data.senderId, amount: auraAmount },
      });
    } catch (e) {
      console.error('Non-blocking notification error:', e);
    }

    return result;
  }

  /**
   * Toggles a reaction (emoji) for a Kudos post by a user.
   * If already reacted with this emoji, removes it.
   * If not reacted, creates it.
   * Returns updated reaction counts and user's selected reactions for the post.
   */
  static async toggleReaction(kudosId: string, userId: string, emoji: string) {
    if (!kudosId || !userId || !emoji) {
      throw new ValidationError('Kudos ID, User ID, and emoji are required');
    }

    if (!ALLOWED_KUDOS_EMOJIS.includes(emoji as KudosEmoji)) {
      throw new ValidationError(`Invalid reaction emoji. Supported: ${ALLOWED_KUDOS_EMOJIS.join(', ')}`);
    }

    const kudos = await prisma.kudos.findUnique({
      where: { id: kudosId },
      select: { id: true },
    });

    if (!kudos) {
      throw new NotFoundError('Kudos post not found');
    }

    const existing = await prisma.kudosReaction.findUnique({
      where: {
        kudosId_userId_emoji: {
          kudosId,
          userId,
          emoji,
        },
      },
    });

    let reacted: boolean;
    if (existing) {
      await prisma.kudosReaction.delete({
        where: { id: existing.id },
      });
      reacted = false;
    } else {
      await prisma.kudosReaction.create({
        data: {
          kudosId,
          userId,
          emoji,
        },
      });
      reacted = true;
    }

    const counts = await this.getReactionCounts(kudosId);
    const userReactions = await this.getUserReactions(kudosId, userId);

    return {
      kudosId,
      emoji,
      reacted,
      counts,
      userReactions,
    };
  }

  /**
   * Retrieves aggregated reaction counts for a Kudos post.
   */
  static async getReactionCounts(kudosId: string): Promise<Record<string, number>> {
    const grouped = await prisma.kudosReaction.groupBy({
      by: ['emoji'],
      where: { kudosId },
      _count: { emoji: true },
    });

    const counts: Record<string, number> = {};
    for (const item of grouped) {
      counts[item.emoji] = item._count.emoji;
    }
    return counts;
  }

  /**
   * Retrieves reaction emojis selected by a specific user for a Kudos post.
   */
  static async getUserReactions(kudosId: string, userId: string): Promise<string[]> {
    const reactions = await prisma.kudosReaction.findMany({
      where: { kudosId, userId },
      select: { emoji: true },
    });
    return reactions.map((r) => r.emoji);
  }

  /**
   * Retrieves recent Kudos moments for the Aura Wall with persisted reactions
   * and the calling user's active reactions.
   */
  static async getRecentKudos(limit = 20, currentUserId?: string) {
    const kudosList = await prisma.kudos.findMany({
      include: {
        sender: { select: { id: true, name: true, email: true } },
        receiver: { select: { id: true, name: true, email: true } },
        reactions: {
          select: {
            emoji: true,
            userId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return kudosList.map((k) => {
      const counts: Record<string, number> = {};
      const userReactions: string[] = [];

      for (const r of k.reactions) {
        counts[r.emoji] = (counts[r.emoji] || 0) + 1;
        if (currentUserId && r.userId === currentUserId) {
          userReactions.push(r.emoji);
        }
      }

      const { reactions: _rawReactions, ...rest } = k;
      return {
        ...rest,
        reactions: counts,
        userReactions,
      };
    });
  }
}

