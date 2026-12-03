import type { AuthenticatedContext } from '../../types/express.d.js';
import { ApiError } from '../../utils/ApiError.js';
import { authRepository } from './auth.repository.js';

export const authService = {
  async getCurrentUserProfile(authContext: AuthenticatedContext) {
    const user = await authRepository.findUserWithRolesById(
      authContext.user.id
    );

    if (!user) {
      throw ApiError.notFound('User not found');
    }

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        status: user.status,
        roles: user.roles.map((entry) => entry.role),
        createdAt: user.createdAt,
      },
      session: authContext.session,
    };
  },
};
