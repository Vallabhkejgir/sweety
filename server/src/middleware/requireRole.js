import { findUserById } from '../modules/auth/auth.repo.js';
import { AppError } from '../utils/AppError.js';

export function requireRole(...allowedRoles) {
  return async function roleGuard(req, _res, next) {
    if (!req.session || !req.session.userId) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }

    const user = await findUserById(req.session.userId);
    if (!user) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    }

    if (!allowedRoles.includes(user.role)) {
      return next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to access this resource.'
        )
      );
    }

    req.user = user;
    return next();
  };
}
