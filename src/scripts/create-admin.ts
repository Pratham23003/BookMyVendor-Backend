import 'dotenv/config';
import { z } from 'zod';
import { auth } from '../config/auth.js';
import { disconnectDatabase, prisma } from '../config/database.js';
import { AccountStatus, Role } from '../generated/prisma/enums.js';

const adminArgsSchema = z.object({
  email: z.string().email('Valid email is required'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  password: z
    .string()
    .min(12, 'Admin password must be at least 12 characters')
    .max(128)
    .optional(),
});

function parseCliArgs(argv: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg?.startsWith('--')) continue;
    const key = arg.slice(2);
    const value = argv[i + 1];
    if (value && !value.startsWith('--')) {
      result[key] = value;
      i += 1;
    }
  }
  return result;
}

async function provisionAdmin(): Promise<void> {
  const rawArgs = parseCliArgs(process.argv.slice(2));
  const parsed = adminArgsSchema.safeParse({
    email: rawArgs.email ?? process.env.ADMIN_EMAIL,
    name: rawArgs.name ?? process.env.ADMIN_NAME ?? 'Platform Admin',
    password: rawArgs.password ?? process.env.ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    console.error('Invalid admin provisioning arguments:');
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
    }
    console.error(
      '\nUsage: npm run admin:create -- --email admin@example.com --name "Admin Name" --password "StrongPassword123!"'
    );
    process.exitCode = 1;
    return;
  }

  const { email, name, password } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, email: true, status: true },
  });

  let userId: string;

  if (existingUser) {
    userId = existingUser.id;
    await prisma.user.update({
      where: { id: userId },
      data: {
        emailVerified: true,
        status: AccountStatus.ACTIVE,
      },
    });
  } else {
    if (!password) {
      console.error(
        'Password (--password or ADMIN_PASSWORD) is required when creating a new admin account.'
      );
      process.exitCode = 1;
      return;
    }

    const signUpResult = await auth.api.signUpEmail({
      body: {
        email: normalizedEmail,
        name,
        password,
      },
    });

    if (!signUpResult?.user?.id) {
      throw new Error('Failed to create admin user via Better Auth');
    }

    userId = signUpResult.user.id;
    await prisma.user.update({
      where: { id: userId },
      data: {
        emailVerified: true,
        status: AccountStatus.ACTIVE,
      },
    });
  }

  await prisma.userRole.upsert({
    where: {
      userId_role: {
        userId,
        role: Role.ADMIN,
      },
    },
    update: {},
    create: {
      userId,
      role: Role.ADMIN,
    },
  });

  console.log(
    `[admin:create] ADMIN role provisioned for ${normalizedEmail} (userId: ${userId})`
  );
}

provisionAdmin()
  .catch((error: unknown) => {
    console.error(
      '[admin:create] Failed:',
      error instanceof Error ? error.message : String(error)
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
