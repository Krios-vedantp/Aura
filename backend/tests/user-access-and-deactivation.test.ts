import test from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/lib/prisma';
import { UserService } from '../src/services/user.service';
import { AuthService } from '../src/services/auth.service';
import { AuraService } from '../src/services/aura.service';
import { hashPassword, encrypt } from '../src/lib/auth';
import { AuthenticationError, AuthorizationError, NotFoundError, ValidationError } from '../src/lib/errors';

/**
 * FIX 1 (Profile Data Exposure) & FIX 3 (Safe User Deactivation) Test Suite
 */
test('FIX 1 & FIX 3: User Profile Access Control and Safe Deactivation', async (t) => {
  const timestamp = Date.now();
  const testPassword = 'Password123!';
  const passwordHash = await hashPassword(testPassword);

  // Setup test roles
  let memberRole = await prisma.role.findUnique({ where: { name: 'MEMBER' } });
  if (!memberRole) {
    memberRole = await prisma.role.create({ data: { name: 'MEMBER' } });
  }

  let adminRole = await prisma.role.findUnique({ where: { name: 'ADMIN' } });
  if (!adminRole) {
    adminRole = await prisma.role.create({ data: { name: 'ADMIN' } });
  }

  let superAdminRole = await prisma.role.findUnique({ where: { name: 'SUPERADMIN' } });
  if (!superAdminRole) {
    superAdminRole = await prisma.role.create({ data: { name: 'SUPERADMIN' } });
  }

  // Create Member A (Target)
  const memberA = await prisma.user.create({
    data: {
      email: `member_a_${timestamp}@kaiaura.com`,
      name: 'Alice Member',
      employeeId: `EMP-A-${timestamp}`,
      passwordHash,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  // Create Member B (Caller)
  const memberB = await prisma.user.create({
    data: {
      email: `member_b_${timestamp}@kaiaura.com`,
      name: 'Bob Member',
      employeeId: `EMP-B-${timestamp}`,
      passwordHash,
      status: 'ACTIVE',
      roles: { create: { roleId: memberRole.id } },
    },
  });

  // Create Admin
  const adminUser = await prisma.user.create({
    data: {
      email: `admin_${timestamp}@kaiaura.com`,
      name: 'Adam Admin',
      employeeId: `EMP-ADMIN-${timestamp}`,
      passwordHash,
      status: 'ACTIVE',
      roles: { create: { roleId: adminRole.id } },
    },
  });

  // Create a historical transaction and task assignment for Member A
  const transaction = await AuraService.addTransaction({
    userId: memberA.id,
    type: 'TASK_REWARD',
    amount: 150,
    description: 'Completed Project Milestone',
    sourceType: 'TASK',
  });

  // ─── FIX 1 TESTS: Profile Field-Level Access Control ─────────────────────────

  await t.test('1. Member viewing another member receives only public profile fields', async () => {
    const profile = await UserService.getUserById(memberA.id, memberB.id, ['MEMBER']);

    assert.equal(profile.id, memberA.id);
    assert.equal(profile.name, 'Alice Member');
    assert.ok(Array.isArray(profile.teams));

    // Restricted fields must NOT be present on the public profile object
    assert.equal((profile as any).email, undefined, 'email must not be exposed to other members');
    assert.equal((profile as any).employeeId, undefined, 'employeeId must not be exposed to other members');
    assert.equal((profile as any).status, undefined, 'status must not be exposed to other members');
    assert.equal((profile as any).passwordHash, undefined, 'passwordHash must never be exposed');
    assert.equal((profile as any).createdAt, undefined, 'createdAt must not be exposed on public profile');
    assert.equal((profile as any).batch, undefined, 'batch must not be exposed on public profile');
    assert.equal((profile as any).roles, undefined, 'roles must not be exposed on public profile');
  });

  await t.test('2. Member viewing themselves receives their own permitted account information', async () => {
    const profile = await UserService.getUserById(memberA.id, memberA.id, ['MEMBER']);

    assert.equal(profile.id, memberA.id);
    assert.equal(profile.name, 'Alice Member');
    assert.equal((profile as any).email, memberA.email);
    assert.equal((profile as any).employeeId, memberA.employeeId);
    assert.equal((profile as any).status, 'ACTIVE');
    assert.ok((profile as any).createdAt instanceof Date);
    assert.deepEqual((profile as any).roles, ['MEMBER']);
    assert.equal((profile as any).passwordHash, undefined, 'passwordHash must NEVER be returned to self');
  });

  await t.test('3. Admin viewing any user receives authorized administrative fields without secrets', async () => {
    const profile = await UserService.getUserById(memberA.id, adminUser.id, ['ADMIN']);

    assert.equal(profile.id, memberA.id);
    assert.equal(profile.name, 'Alice Member');
    assert.equal((profile as any).email, memberA.email);
    assert.equal((profile as any).employeeId, memberA.employeeId);
    assert.equal((profile as any).status, 'ACTIVE');
    assert.deepEqual((profile as any).roles, ['MEMBER']);
    assert.equal((profile as any).passwordHash, undefined, 'passwordHash must NEVER be returned to admin');
  });

  await t.test('4. Non-existent or invalid user ID rejects safely', async () => {
    await assert.rejects(
      async () => UserService.getUserById('non-existent-user-cuid', memberB.id, ['MEMBER']),
      (err: any) => err instanceof NotFoundError
    );

    await assert.rejects(
      async () => UserService.getUserById('', memberB.id, ['MEMBER']),
      (err: any) => err instanceof ValidationError
    );
  });

  // ─── FIX 3 TESTS: Safe User Deactivation & Historical Data Integrity ────────

  await t.test('5. Self-deactivation is strictly rejected', async () => {
    await assert.rejects(
      async () => UserService.deleteUser(adminUser.id, ['ADMIN'], adminUser.id),
      (err: any) => err instanceof AuthorizationError && err.message.includes('cannot deactivate your own account')
    );
  });

  await t.test('6. Admin cannot deactivate another Admin or Superadmin', async () => {
    const otherAdmin = await prisma.user.create({
      data: {
        email: `other_admin_${timestamp}@kaiaura.com`,
        name: 'Other Admin',
        employeeId: `EMP-OADMIN-${timestamp}`,
        passwordHash,
        status: 'ACTIVE',
        roles: { create: { roleId: adminRole.id } },
      },
    });

    await assert.rejects(
      async () => UserService.deleteUser(otherAdmin.id, ['ADMIN'], adminUser.id),
      (err: any) => err instanceof AuthorizationError && err.message.includes('Admins cannot deactivate other Admins')
    );
  });

  await t.test('7. Deactivating a user soft-deletes the account and sets status to INACTIVE', async () => {
    const result = await UserService.deleteUser(memberA.id, ['ADMIN'], adminUser.id);
    assert.equal(result.success, true);
    assert.equal(result.status, 'INACTIVE');

    const updatedUser = await prisma.user.findUnique({ where: { id: memberA.id } });
    assert.ok(updatedUser);
    assert.equal(updatedUser.status, 'INACTIVE');
    assert.ok(updatedUser.passwordChangedAt instanceof Date);
  });

  await t.test('8. Deactivation 100% PRESERVES all historical ledger transactions and audit logs', async () => {
    // Member A's Aura transactions MUST still exist in the database
    const transactions = await prisma.auraTransaction.findMany({ where: { userId: memberA.id } });
    assert.equal(transactions.length, 1);
    assert.equal(transactions[0].id, transaction.id);
    assert.equal(transactions[0].amount, 150);

    // Ledger balance calculation still functions on historical records
    const available = await AuraService.getAvailableAura(memberA.id);
    assert.equal(available, 150);

    // Verify USER_DEACTIVATED audit log entry exists
    const auditLogs = await prisma.auditLog.findMany({
      where: { entityType: 'User', entityId: memberA.id, action: 'USER_DEACTIVATED' },
    });
    assert.ok(auditLogs.length >= 1);
    assert.equal(auditLogs[0].actorId, adminUser.id);
  });

  await t.test('9. Inactive user cannot log in (AuthService.login rejects)', async () => {
    await assert.rejects(
      async () => AuthService.login(memberA.email, testPassword),
      (err: any) => err instanceof AuthenticationError && err.message === 'Invalid credentials'
    );
  });

  // Cleanup test users
  try {
    await prisma.auraTransaction.deleteMany({ where: { userId: memberA.id } });
    await prisma.auditLog.deleteMany({ where: { entityId: memberA.id } });
    await prisma.userRole.deleteMany({ where: { userId: { in: [memberA.id, memberB.id, adminUser.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [memberA.id, memberB.id, adminUser.id] } } });
  } catch (cleanErr) {
    // Non-fatal cleanup
  }
});
