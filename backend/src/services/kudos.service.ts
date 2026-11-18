import { prisma } from '../lib/prisma';
import { ValidationError } from '../lib/errors';
import { AuraService } from './aura.service';
import { NotificationService } from './notification.service';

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
   * Retrieves recent Kudos moments for the Aura Wall.
   */
  static async getRecentKudos(limit = 20) {
    return await prisma.kudos.findMany({
      include: {
        sender: { select: { id: true, name: true, email: true } },
        receiver: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
