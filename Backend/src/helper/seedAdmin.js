import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { env } from '../config/env.js';
import { db, closeDbConnection } from '../config/db.js';
import { users, admins } from '../model/index.js';

async function seedAdmin() {
  const email = env.adminSeed.email.toLowerCase();
  const existing = await db
    .select({ id: users.id, userType: users.userType })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing.length > 0) {
    console.log(`Admin account already exists for ${email} (userId: ${existing[0].id}).`);
    return;
  }

  const passwordHash = await bcrypt.hash(env.adminSeed.password, 12);

  await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(users).values({
      fullName: env.adminSeed.name,
      email,
      phone: env.adminSeed.phone,
      passwordHash,
      userType: 'admin',
      gender: 'female',
      faceVerified: true,
      faceVerificationStatus: 'verified',
      isActive: true,
    });

    await tx.insert(admins).values({
      userId: inserted.insertId,
      department: 'Operations',
      designation: 'Super Admin',
      isSuperAdmin: true,
      permissions: ['*'],
    });

    console.log(`Seeded super admin account: ${email} (userId: ${inserted.insertId}).`);
  });
}

seedAdmin()
  .catch((err) => {
    console.error('Failed to seed admin:', err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDbConnection();
  });
