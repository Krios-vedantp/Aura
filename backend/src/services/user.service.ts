import { prisma } from '../lib/prisma';
import { AuthorizationError, NotFoundError, ValidationError } from '../lib/errors';
import { hashPassword } from '../lib/auth';

/**
 * UserService
 * 
 * Responsible for all business logic related to Users.
 */
export class UserService {
  
  static async getUserById(targetUserId: string, callerUserId?: string, callerRoles: string[] = []) {
    if (!targetUserId || typeof targetUserId !== 'string' || targetUserId.trim() === '') {
      throw new ValidationError('User ID is required');
    }

    const trimmedId = targetUserId.trim();
    if (trimmedId.length > 100) {
      throw new ValidationError('Invalid User ID format');
    }

    const isSelf = callerUserId === trimmedId;
    const isAdminOrSuperAdmin = callerRoles.some(r => ['ADMIN', 'SUPERADMIN'].includes(r.toUpperCase()));
    const canAccessRestricted = isSelf || isAdminOrSuperAdmin;

    if (canAccessRestricted) {
      const user = await prisma.user.findUnique({
        where: { id: trimmedId },
        select: {
          id: true,
          employeeId: true,
          name: true,
          email: true,
          avatarUrl: true,
          status: true,
          createdAt: true,
          batch: { select: { id: true, name: true, year: true } },
          roles: { select: { role: { select: { id: true, name: true } } } },
          teamMembers: { select: { team: { select: { id: true, name: true } }, role: true } },
        }
      });

      if (!user) throw new NotFoundError('User not found');

      return {
        id: user.id,
        employeeId: user.employeeId,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        status: user.status,
        createdAt: user.createdAt,
        batch: user.batch,
        roles: user.roles.map(r => r.role.name),
        teams: user.teamMembers.map(tm => ({ id: tm.team.id, name: tm.team.name, role: tm.role })),
      };
    } else {
      // Public profile view for other members: only public fields exposed
      const user = await prisma.user.findUnique({
        where: { id: trimmedId },
        select: {
          id: true,
          name: true,
          avatarUrl: true,
          teamMembers: { select: { team: { select: { id: true, name: true } }, role: true } },
        }
      });

      if (!user) throw new NotFoundError('User not found');

      return {
        id: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl,
        teams: user.teamMembers.map(tm => ({ id: tm.team.id, name: tm.team.name, role: tm.role })),
      };
    }
  }

  static async getUsers() {
    return await prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        employeeId: true,
        name: true,
        email: true,
        status: true,
        createdAt: true,
        batch: { select: { name: true, year: true } },
        roles: { include: { role: true } },
        teamMembers: { include: { team: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  static async createUser(data: { email: string, name: string, employeeId: string, roleName: string, teamId?: string }) {
    if (!data.email || !data.name || !data.employeeId || !data.roleName) {
      throw new ValidationError('Missing required user fields');
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    const normalizedEmployeeId = data.employeeId.trim();

    // 1. Check for duplicate Email
    const existingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existingUser) throw new ValidationError('Email already in use');

    // 2. Check for duplicate Employee ID
    const existingEmployee = await prisma.user.findUnique({ where: { employeeId: normalizedEmployeeId } });
    if (existingEmployee) throw new ValidationError('An employee with this Employee ID already exists');

    const role = await prisma.role.findUnique({ where: { name: data.roleName } });
    if (!role) throw new ValidationError(`Role ${data.roleName} does not exist`);

    const defaultPasswordHash = await hashPassword('changeme123');

    return await prisma.user.create({
      data: {
        email: normalizedEmail,
        name: data.name.trim(),
        employeeId: normalizedEmployeeId,
        passwordHash: defaultPasswordHash,
        roles: {
          create: { roleId: role.id }
        },
        ...(data.teamId && {
          teamMembers: {
            create: { teamId: data.teamId, role: 'MEMBER' }
          }
        })
      },
      select: { id: true, email: true, name: true, status: true }
    });
  }

  /**
   * Deactivates a user (safe soft-delete).
   * Preserves all historical Aura transactions, tasks, assignments, submissions, reviews,
   * kudos, and audit logs.
   * Cancels pending reset requests, removes active squad membership, sets status to INACTIVE,
   * updates passwordChangedAt to immediately invalidate any active JWT sessions, and blocks future logins.
   */
  static async deleteUser(targetUserId: string, callerRoles: string[] = [], callerUserId?: string) {
    if (!targetUserId || typeof targetUserId !== 'string' || targetUserId.trim() === '') {
      throw new ValidationError('User ID is required');
    }

    const trimmedId = targetUserId.trim();

    if (callerUserId && trimmedId === callerUserId) {
      throw new AuthorizationError('You cannot deactivate your own account');
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: trimmedId },
      include: { roles: { include: { role: true } } },
    });

    if (!targetUser) throw new NotFoundError('User not found');

    const targetIsSuperAdmin = targetUser.roles.some((r) => r.role.name.toUpperCase() === 'SUPERADMIN');
    const targetIsAdmin = targetUser.roles.some((r) => r.role.name.toUpperCase() === 'ADMIN');
    const callerIsSuperAdmin = callerRoles.some((r) => r.toUpperCase() === 'SUPERADMIN');

    // Rule: Admins cannot deactivate Superadmins or other Admins
    if (!callerIsSuperAdmin && (targetIsSuperAdmin || targetIsAdmin)) {
      throw new AuthorizationError('Admins cannot deactivate other Admins or Superadmins');
    }

    // Safety rule: Never deactivate the last active Superadmin
    if (targetIsSuperAdmin) {
      const activeSuperAdminCount = await prisma.user.count({
        where: {
          status: 'ACTIVE',
          roles: { some: { role: { name: 'SUPERADMIN' } } },
        },
      });
      if (activeSuperAdminCount <= 1) {
        throw new AuthorizationError('Cannot deactivate the last active Superadmin account');
      }
    }

    // Safe deactivation transaction: preserves ALL financial, task, and audit history
    await prisma.$transaction(async (tx: any) => {
      // 1. Cancel pending password reset requests for this user
      await tx.passwordResetRequest.updateMany({
        where: {
          userId: trimmedId,
          status: { in: ['PENDING', 'VERIFIED', 'LINK_ISSUED'] },
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: 'User deactivated',
        },
      });

      // 2. Remove user from active squad memberships so team leaderboards reflect active roster
      await tx.teamMember.deleteMany({ where: { userId: trimmedId } });

      // 3. Mark user INACTIVE and set passwordChangedAt to now (invalidates existing JWTs immediately)
      await tx.user.update({
        where: { id: trimmedId },
        data: {
          status: 'INACTIVE',
          passwordChangedAt: new Date(),
        },
      });

      // 4. Record audit log preserving complete attribution
      await tx.auditLog.create({
        data: {
          action: 'USER_DEACTIVATED',
          entityType: 'User',
          entityId: trimmedId,
          actorId: callerUserId || null,
          metadata: {
            targetUserId: trimmedId,
            targetUserName: targetUser.name,
            targetUserEmail: targetUser.email,
            deactivatedAt: new Date().toISOString(),
          },
        },
      });
    });

    return { success: true, message: 'Member deactivated successfully', status: 'INACTIVE' };
  }
}
