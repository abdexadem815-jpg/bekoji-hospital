import type { NextFunction, Request, Response } from 'express';
import type { PermissionCode } from '../../shared/types.ts';
import { AppError } from './errorHandler.ts';

export function requirePermission(...required: PermissionCode[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }

    const hasAny = required.some((perm) => user.permissions.includes(perm));
    if (!hasAny) {
      next(
        new AppError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action.'
        )
      );
      return;
    }

    next();
  };
}
