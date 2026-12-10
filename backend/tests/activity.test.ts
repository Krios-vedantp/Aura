import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { ActivityService } from '../src/services/activity.service';

/**
 * FIX 4 (Real Activity Feed vs Fake Placeholder Data) Test Suite
 */
test('FIX 4: ActivityService aggregates real verified application events without mock data', async (t) => {
  const timestamp = Date.now();

  let memberRole = await prisma.role.findUnique({ where: { name: 'MEMBER' } });
  if (!memberRole) {
    memberRole = await prisma.role.create({ data: { name: 'MEMBER' } });
  }

  // Create Sender and Receiver
  const sender = await prisma.user.create({
    data: {
      email: `act_sender_${timestamp}@kaiaura.com`,
      name: 'Sarah Sender',
      employeeId: `EMP-S-${timestamp}`,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  const receiver = await prisma.user.create({
    data: {
      email: `act_recv_${timestamp}@kaiaura.com`,
      name: 'Ryan Receiver',
      employeeId: `EMP-R-${timestamp}`,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  // Create Store Item
  const storeItem = await prisma.storeItem.create({
    data: {
      name: `KAI Water Bottle ${timestamp}`,
      description: 'Stainless steel bottle',
      basePrice: 50,
      stock: 10,
      status: 'ACTIVE',
    },
  });

  // Create real Kudos
  const kudos = await prisma.kudos.create({
    data: {
      senderId: sender.id,
      receiverId: receiver.id,
      message: 'Great help on the deployment release!',
      createdAt: new Date(),
    },
  });

  // Create real Store Redemption
  const redemption = await prisma.redemption.create({
    data: {
      userId: receiver.id,
      storeItemId: storeItem.id,
      auraCost: 50,
      status: 'PENDING',
      redeemedAt: new Date(Date.now() + 1000), // 1 second later
    },
  });

  await t.test('1. Fetches real events with correct actor, target, and description', async () => {
    const activities = await ActivityService.getRecentActivity(10);
    assert.ok(activities.length >= 2, 'Should return at least the 2 created events');

    const kudosEvent = activities.find((a) => a.id === `kudos-${kudos.id}`);
    assert.ok(kudosEvent, 'Kudos event must exist in feed');
    assert.equal(kudosEvent.type, 'KUDOS');
    assert.equal(kudosEvent.actor.id, sender.id);
    assert.equal(kudosEvent.actor.name, 'Sarah Sender');
    assert.equal(kudosEvent.target, 'Ryan Receiver');
    assert.ok(kudosEvent.description.includes('Ryan Receiver'));

    const redemptionEvent = activities.find((a) => a.id === `redemption-${redemption.id}`);
    assert.ok(redemptionEvent, 'Redemption event must exist in feed');
    assert.equal(redemptionEvent.type, 'STORE_REDEMPTION');
    assert.equal(redemptionEvent.actor.id, receiver.id);
    assert.equal(redemptionEvent.actor.name, 'Ryan Receiver');
    assert.ok(redemptionEvent.description.includes(storeItem.name));
  });

  await t.test('2. Events are sorted descending by timestamp', async () => {
    const activities = await ActivityService.getRecentActivity(10);
    for (let i = 0; i < activities.length - 1; i++) {
      const t1 = new Date(activities[i].timestamp).getTime();
      const t2 = new Date(activities[i + 1].timestamp).getTime();
      assert.ok(t1 >= t2, 'Events must be ordered from most recent to oldest');
    }
  });

  await t.test('3. Privacy: Activities never expose email or employeeId', async () => {
    const activities = await ActivityService.getRecentActivity(10);
    for (const act of activities) {
      assert.equal((act.actor as any).email, undefined, 'Actor email must not be exposed');
      assert.equal((act.actor as any).employeeId, undefined, 'Actor employeeId must not be exposed');
    }
  });

  // Cleanup
  try {
    await prisma.kudos.deleteMany({ where: { id: kudos.id } });
    await prisma.redemption.deleteMany({ where: { id: redemption.id } });
    await prisma.storeItem.deleteMany({ where: { id: storeItem.id } });
    await prisma.userRole.deleteMany({ where: { userId: { in: [sender.id, receiver.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [sender.id, receiver.id] } } });
  } catch (cleanErr) {
    // Non-fatal cleanup
  }
});
