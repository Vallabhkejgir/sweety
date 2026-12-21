import bcrypt from 'bcrypt';
import { AppError } from '../../utils/AppError.js';
import { createUser, findUserByEmail, findUserById } from './auth.repo.js';

const BCRYPT_ROUNDS = 12;

function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role || 'PATIENT',
  };
}

export async function registerUser({ name, email, password }) {
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new AppError(
      409,
      'EMAIL_TAKEN',
      'An account with this email already exists.',
      { email: 'An account with this email already exists.' }
    );
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  try {
    const user = await createUser({ name, email, passwordHash });
    return toPublicUser(user);
  } catch (err) {
    if (err && err.code === '23505') {
      throw new AppError(
        409,
        'EMAIL_TAKEN',
        'An account with this email already exists.',
        { email: 'An account with this email already exists.' }
      );
    }
    throw err;
  }
}

export async function authenticateUser({ email, password }) {
  const user = await findUserByEmail(email);
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const matches = await bcrypt.compare(password, user.password_hash);
  if (!matches) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  return toPublicUser(user);
}

export async function getCurrentUser(userId) {
  const user = await findUserById(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  return toPublicUser(user);
}
