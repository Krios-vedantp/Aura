import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { KudosService } from '../src/services/kudos.service';
import { ValidationError, NotFoundError } from '../src/lib/errors';

/**
 * FIX 5 (Persistent Kudos Reactions) Test Suite
 */
test('FIX 5: Persistent Kudos Reactions - Add, Toggle, Counts & Concurrency', async (t) => {
  const timestamp = Date.now();

  let memberRole = await prisma.role.findUnique({ where: { name: 'MEMBER' } });
  if (!memberRole) {
    memberRole = await prisma.role.create({ data: { name: 'MEMBER' } });
  }

  // Create Users
  const user1 = await prisma.user.create({
    data: {
      email: `kudos_u1_${timestamp}@kaiaura.com`,
      name: 'User One',
      employeeId: `EMP-KU1-${timestamp}`,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  const user2 = await prisma.user.create({
    data: {
      email: `kudos_u2_${timestamp}@kaiaura.com`,
      name: 'User Two',
      employeeId: `EMP-KU2-${timestamp}`,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  // Create Kudos post
  const kudos = await prisma.kudos.create({
    data: {
      senderId: user1.id,
      receiverId: user2.id,
      message: 'Awesome collaboration on the Q4 release!',
    },
  });

  await t.test('1. User can react with a valid emoji and reaction is persisted in DB', async () => {
    const res = await KudosService.toggleReaction(kudos.id, user1.id, '🔥');
    assert.equal(res.reacted, true);
    assert.equal(res.counts['🔥'], 1);
    assert.deepEqual(res.userReactions, ['🔥']);

    // Verify in database directly
    const dbReaction = await prisma.kudosReaction.findUnique({
      where: {
        kudosId_userId_emoji: {
          kudosId: kudos.id,
          userId: user1.id,
          emoji: '🔥',
        },
      },
    });
    assert.ok(dbReaction, 'Reaction record must exist in PostgreSQL');
    assert.equal(dbReaction.emoji, '🔥');
  });

  await t.test('2. Toggling the same reaction removes it (un-react) and updates count', async () => {
    const res = await KudosService.toggleReaction(kudos.id, user1.id, '🔥');
    assert.equal(res.reacted, false);
    assert.equal(res.counts['🔥'] || 0, 0);
    assert.ok(!res.userReactions.includes('🔥'));

    const dbReaction = await prisma.kudosReaction.findUnique({
      where: {
        kudosId_userId_emoji: {
          kudosId: kudos.id,
          userId: user1.id,
          emoji: '🔥',
        },
      },
    });
    assert.equal(dbReaction, null, 'Reaction must be deleted from DB');
  });

  await t.test('3. Multiple users can react and counts aggregate accurately', async () => {
    // User 1 reacts with Rocket
    await KudosService.toggleReaction(kudos.id, user1.id, '🚀');
    // User 2 also reacts with Rocket
    const res2 = await KudosService.toggleReaction(kudos.id, user2.id, '🚀');

    assert.equal(res2.counts['🚀'], 2, 'Count for Rocket must be 2');
    assert.ok(res2.userReactions.includes('🚀'));

    // User 2 also reacts with Heart
    const res3 = await KudosService.toggleReaction(kudos.id, user2.id, '❤️');
    assert.equal(res3.counts['❤️'], 1);
    assert.ok(res3.userReactions.includes('❤️'));
  });

  await t.test('4. getRecentKudos delivers persisted counts and user-specific selections', async () => {
    const recent = await KudosService.getRecentKudos(10, user2.id);
    const target = recent.find((k) => k.id === kudos.id);

    assert.ok(target, 'Kudos post must be returned');
    assert.equal(target.reactions['🚀'], 2);
    assert.equal(target.reactions['❤️'], 1);
    // User 2 selected both Rocket and Heart
    assert.ok(target.userReactions.includes('🚀'));
    assert.ok(target.userReactions.includes('❤️'));
  });

  await t.test('5. Invalid emoji is rejected with ValidationError', async () => {
    await assert.rejects(
      async () => KudosService.toggleReaction(kudos.id, user1.id, '🦄'),
      (err: any) => err instanceof ValidationError && err.message.includes('Invalid reaction emoji')
    );
  });

  await t.test('6. Non-existent Kudos ID is rejected with NotFoundError', async () => {
    await assert.rejects(
      async () => KudosService.toggleReaction('non-existent-kudos-id', user1.id, '🔥'),
      (err: any) => err instanceof NotFoundError
    );
  });

  // Cleanup
  try {
    await prisma.kudosReaction.deleteMany({ where: { kudosId: kudos.id } });
    await prisma.kudos.deleteMany({ where: { id: kudos.id } });
    await prisma.userRole.deleteMany({ where: { userId: { in: [user1.id, user2.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [user1.id, user2.id] } } });
  } catch (cleanErr) {
    // Non-fatal cleanup
  }
});
