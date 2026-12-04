import type { AccountStatus, Role } from '../generated/prisma/enums.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  status: AccountStatus;
  roles: Role[];
}

export interface AuthenticatedContext {
  user: AuthenticatedUser;
  session: {
    id: string;
    expiresAt: Date;
  };
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
      rawBody?: string;
      requestId?: string;
    }
  }
}

export {};
