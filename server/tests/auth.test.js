import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { query } from '../src/config/db.js';
import { resetTestDb } from './helpers/testDb.js';

const app = createApp();

describe('Authentication API', () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it('registers a new user, hashes password with bcrypt, and establishes a session', async () => {
    const agent = request.agent(app);

    const res = await agent.post('/api/auth/register').send({
      name: 'Maya Patel',
      email: '  Maya@Example.COM ',
      password: 'SecurePassword123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({
      name: 'Maya Patel',
      email: 'maya@example.com',
    });
    expect(res.body.user.password).toBeUndefined();
    expect(res.body.user.password_hash).toBeUndefined();

    // Verify password is stored hashed with bcrypt, never plain text
    const dbUser = await query('SELECT password_hash FROM users WHERE email = $1', [
      'maya@example.com',
    ]);
    expect(dbUser.rows[0].password_hash).toMatch(/^\$2[ab]\$12\$/);
    expect(dbUser.rows[0].password_hash).not.toContain('SecurePassword123!');

    // Session cookie grants access to /me
    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('maya@example.com');
  });

  it('rejects duplicate email registration case-insensitively with 409', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'User One',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    const dup = await request(app).post('/api/auth/register').send({
      name: 'User Two',
      email: 'DUP@Example.com',
      password: 'Password456!',
    });

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('rejects passwords exceeding bcrypt 72-byte UTF-8 limit', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Long Pass',
      email: 'long@example.com',
      password: 'a'.repeat(73),
    });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('72 bytes');
  });

  it('logs in valid users, rejects wrong password or unknown email generically, and revokes session on logout', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Maya Patel',
      email: 'maya@example.com',
      password: 'Password123!',
    });

    const wrongPass = await request(app).post('/api/auth/login').send({
      email: 'maya@example.com',
      password: 'WrongPassword!',
    });
    expect(wrongPass.status).toBe(401);
    expect(wrongPass.body.error.message).toBe('Invalid email or password.');

    const unknownEmail = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'Password123!',
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body.error.message).toBe('Invalid email or password.');

    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: 'MAYA@example.com',
      password: 'Password123!',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('maya@example.com');

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(204);

    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });
});
