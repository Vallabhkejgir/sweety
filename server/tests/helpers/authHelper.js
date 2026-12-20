import request from 'supertest';

export async function createAuthenticatedAgent(app, overrides = {}) {
  const agent = request.agent(app);
  const payload = {
    name: overrides.name ?? 'Test User',
    email: overrides.email ?? 'test@sweety.app',
    password: overrides.password ?? 'StrongPass123!',
  };

  const res = await agent.post('/api/auth/register').send(payload);
  if (res.status !== 201) {
    throw new Error(`Failed to register test user: ${res.status} ${JSON.stringify(res.body)}`);
  }

  return { agent, user: res.body.user, credentials: payload };
}
