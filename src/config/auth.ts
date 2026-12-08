import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import { AccountStatus, Role } from '../generated/prisma/enums.js';
import { sendTransactionalEmail } from '../utils/email.js';
import { prisma } from './database.js';
import { env, trustedOrigins } from './env.js';
import { logger } from './logger.js';

const SEVEN_DAYS_IN_SECONDS = 60 * 60 * 24 * 7;
const ONE_DAY_IN_SECONDS = 60 * 60 * 24;

export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  trustedOrigins,
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  ...(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        socialProviders: {
          google: {
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          },
        },
      }
    : {}),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    async sendResetPassword({ user, url }) {
      await sendTransactionalEmail({
        to: user.email,
        subject: 'Reset your BookMyVendor password',
        text: `Reset your password using this link: ${url}`,
        actionUrl: url,
        purpose: 'password-reset',
      });
    },
  },
  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
    async sendVerificationEmail({ user, url }) {
      await sendTransactionalEmail({
        to: user.email,
        subject: 'Verify your BookMyVendor email address',
        text: `Verify your email address using this link: ${url}`,
        actionUrl: url,
        purpose: 'email-verification',
      });
    },
  },
  session: {
    expiresIn: SEVEN_DAYS_IN_SECONDS,
    updateAge: ONE_DAY_IN_SECONDS,
    storeSessionInDatabase: true,
  },
  user: {
    additionalFields: {
      status: {
        type: 'string',
        required: false,
        defaultValue: AccountStatus.ACTIVE,
        input: false,
      },
    },
  },
  advanced: {
    useSecureCookies: env.NODE_ENV === 'production',
    defaultCookieAttributes: {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      path: '/',
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === '/sign-up/email' && ctx.body?.email) {
        const normalizedEmail = String(ctx.body.email).trim().toLowerCase();
        const existing = await prisma.user.findFirst({
          where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
          select: { id: true },
        });
        if (existing) {
          throw new APIError('UNPROCESSABLE_ENTITY', {
            message: 'An account with this email already exists. Please sign in.',
          });
        }
      }
    }),
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const existing = await prisma.user.findUnique({
            where: { email: user.email },
            select: { id: true },
          });
          if (existing) {
            throw new APIError('UNPROCESSABLE_ENTITY', {
              message: 'An account with this email already exists. Please sign in.',
            });
          }
        },
        after: async (user) => {
          await prisma.userRole.upsert({
            where: {
              userId_role: {
                userId: user.id,
                role: Role.CONSUMER,
              },
            },
            update: {},
            create: {
              userId: user.id,
              role: Role.CONSUMER,
            },
          });
          logger.info('Assigned default CONSUMER role to new user', {
            userId: user.id,
          });
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { status: true },
          });

          if (!user || user.status !== AccountStatus.ACTIVE) {
            throw new APIError('FORBIDDEN', {
              message: 'Account is not active. Please contact support.',
            });
          }
        },
      },
    },
  },
});
