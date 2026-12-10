import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { LeaderboardService } from '../src/services/leaderboard.service';
import { AuraService } from '../src/services/aura.service';

/**
 * FIX 2 (Aura Leaderboard Semantics & Aggregation) Test Suite
 */
test('FIX 2: Leaderboard Aggregation Semantics, Privacy & Deterministic Ordering', async (t) => {
  const timestamp = Date.now();

  let memberRole = await prisma.role.findUnique({ where: { name: 'MEMBER' } });
  if (!memberRole) {
    memberRole = await prisma.role.create({ data: { name: 'MEMBER' } });
  }

  // Create User 1 (Alpha)
  const userAlpha = await prisma.user.create({
    data: {
      email: `alpha_${timestamp}@kaiaura.com`,
      name: 'Alpha Achiever',
      employeeId: `EMP-ALPHA-${timestamp}`,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  // Create User 2 (Beta)
  const userBeta = await prisma.user.create({
    data: {
      email: `beta_${timestamp}@kaiaura.com`,
      name: 'Beta Builder',
      employeeId: `EMP-BETA-${timestamp}`,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  // Award positive points to Alpha in CURRENT month
  await AuraService.addTransaction({
    userId: userAlpha.id,
    type: 'TASK_REWARD',
    amount: 200,
    description: 'Alpha Task 1',
    sourceType: 'TASK',
  });

  // Award positive points to Beta in CURRENT month
  await AuraService.addTransaction({
    userId: userBeta.id,
    type: 'TASK_REWARD',
    amount: 100,
    description: 'Beta Task 1',
    sourceType: 'TASK',
  });

  // Simulate spending: Alpha redeems 50 Aura in Store
  await AuraService.addTransaction({
    userId: userAlpha.id,
    type: 'REDEMPTION',
    amount: -50,
    description: 'Store Redemption',
    sourceType: 'STORE',
  });

  // Available balance for Alpha is now 150 (200 - 50)
  const alphaAvailable = await AuraService.getAvailableAura(userAlpha.id);
  assert.equal(alphaAvailable, 150, 'Available spendable balance reflects deductions');

  await t.test('1. Monthly ranking: Alpha is #1 with 200 earned points (spending does NOT reduce earned ranking)', async () => {
    const leaderboard = await LeaderboardService.getLeaderboard({ timeframe: 'monthly' });

    const alphaEntry = leaderboard.find((e) => e.id === userAlpha.id);
    const betaEntry = leaderboard.find((e) => e.id === userBeta.id);

    assert.ok(alphaEntry);
    assert.ok(betaEntry);

    // Alpha earned 200 positive points; the -50 redemption must NOT reduce their 200 earned points!
    assert.equal(alphaEntry.points, 200, 'Earned points must exclude redemptions');
    assert.equal(betaEntry.points, 100);
    assert.ok(alphaEntry.rank < betaEntry.rank, 'Alpha ranks higher than Beta');
  });

  await t.test('2. Privacy preservation: Output DTO never exposes email, employeeId, or raw transactions', async () => {
    const leaderboard = await LeaderboardService.getLeaderboard({ timeframe: 'monthly' });
    const alphaEntry = leaderboard.find((e) => e.id === userAlpha.id);

    assert.ok(alphaEntry);
    assert.equal(alphaEntry.name, 'Alpha Achiever');
    assert.equal((alphaEntry as any).email, undefined, 'Email must never be exposed on leaderboard');
    assert.equal((alphaEntry as any).employeeId, undefined, 'Employee ID must never be exposed on leaderboard');
    assert.equal((alphaEntry as any).status, undefined, 'Account status must never be exposed on leaderboard');
  });

  await t.test('3. All-time ranking aggregates cumulative positive earned points', async () => {
    const leaderboard = await LeaderboardService.getLeaderboard({ timeframe: 'all-time' });

    const alphaEntry = leaderboard.find((e) => e.id === userAlpha.id);
    assert.ok(alphaEntry);
    assert.equal(alphaEntry.timeframe, 'all-time');
    assert.equal(alphaEntry.period, 'All Time');
    assert.equal(alphaEntry.points, 200);
  });

  await t.test('4. Equal score ordering is deterministic (alphabetical tie-breaker)', async () => {
    // Award Beta 100 more points so both Alpha and Beta have exactly 200 points
    await AuraService.addTransaction({
      userId: userBeta.id,
      type: 'BONUS',
      amount: 100,
      description: 'Tie-breaker bonus',
      sourceType: 'MANUAL',
    });

    const leaderboard = await LeaderboardService.getLeaderboard({ timeframe: 'monthly' });
    const alphaEntry = leaderboard.find((e) => e.id === userAlpha.id);
    const betaEntry = leaderboard.find((e) => e.id === userBeta.id);

    assert.ok(alphaEntry);
    assert.ok(betaEntry);
    assert.equal(alphaEntry.points, 200);
    assert.equal(betaEntry.points, 200);

    // Both have 200 points. "Alpha Achiever" precedes "Beta Builder" alphabetically
    assert.equal(alphaEntry.rank + 1, betaEntry.rank, 'Alpha with same points ranks ahead of Beta by name');
  });

  // Cleanup test users
  try {
    await prisma.auraTransaction.deleteMany({ where: { userId: { in: [userAlpha.id, userBeta.id] } } });
    await prisma.userRole.deleteMany({ where: { userId: { in: [userAlpha.id, userBeta.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [userAlpha.id, userBeta.id] } } });
  } catch (cleanErr) {
    // Non-fatal cleanup
  }
});
