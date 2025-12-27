import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';
import { ContextCaptureAgent, resetAgent } from '../../src/agent/context-agent.js';

/**
 * Integration tests for MCP tool functionality
 * Tests the store and retrieve operations as they would be called by MCP
 */
describe('MCP Tools Integration', () => {
  let agent: ContextCaptureAgent;
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `test-mcp-${randomUUID()}`);
    await fs.mkdir(testDir, { recursive: true });
    resetAgent();
    agent = new ContextCaptureAgent({ basePath: testDir });
    await agent.initialize();
    await agent.clear(); // Ensure clean state
  });

  afterEach(async () => {
    resetAgent();
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore
    }
  });

  describe('byterover-store-knowledge tool', () => {
    it('should store code patterns', async () => {
      const messages = `
        User asked how to implement authentication.
        I showed them this pattern:

        class AuthService {
          async login(credentials) {
            const user = await this.userRepo.findByEmail(credentials.email);
            if (!user) throw new Error('User not found');
            const valid = await bcrypt.compare(credentials.password, user.hash);
            if (!valid) throw new Error('Invalid password');
            return this.generateToken(user);
          }
        }
      `;

      const result = await agent.storeKnowledge(messages);

      expect(result.entitiesAdded).toBeGreaterThan(0);
      expect(result.entities.some(e =>
        e.toLowerCase().includes('auth') || e.toLowerCase().includes('login')
      )).toBe(true);
    });

    it('should store API patterns', async () => {
      const messages = `
        To use the OpenAI API:
        import OpenAI from 'openai';
        const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
        const response = await client.chat.completions.create({
          model: 'gpt-4',
          messages: [{ role: 'user', content: 'Hello' }]
        });
      `;

      const result = await agent.storeKnowledge(messages);

      expect(result.entitiesAdded).toBeGreaterThan(0);
    });

    it('should store configuration patterns', async () => {
      const messages = `
        For Vite configuration with React:
        // vite.config.ts
        import { defineConfig } from 'vite';
        import react from '@vitejs/plugin-react';

        export default defineConfig({
          plugins: [react()],
          server: { port: 3000 }
        });
      `;

      const result = await agent.storeKnowledge(messages);

      expect(result.entitiesAdded).toBeGreaterThan(0);
    });
  });

  describe('byterover-retrieve-knowledge tool', () => {
    beforeEach(async () => {
      // Store diverse knowledge
      await agent.storeKnowledge(`
        class DatabaseConnection {
          async connect(connectionString) {
            this.pool = await pg.connect(connectionString);
          }
          async query(sql, params) {
            return this.pool.query(sql, params);
          }
        }
      `);

      await agent.storeKnowledge(`
        class CacheService {
          constructor(redis) {
            this.redis = redis;
          }
          async get(key) {
            return this.redis.get(key);
          }
          async set(key, value, ttl) {
            return this.redis.setex(key, ttl, value);
          }
        }
      `);

      await agent.storeKnowledge(`
        function validateEmail(email) {
          const regex = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
          return regex.test(email);
        }
      `);
    });

    it('should retrieve database-related knowledge', async () => {
      const result = await agent.retrieveKnowledge('database query', 5);

      expect(result.results.length).toBeGreaterThan(0);
      const hasDbRelated = result.results.some(r =>
        r.entity.name.toLowerCase().includes('database') ||
        r.matchedObservations.some(o => o.toLowerCase().includes('query'))
      );
      expect(hasDbRelated).toBe(true);
    });

    it('should retrieve caching knowledge', async () => {
      const result = await agent.retrieveKnowledge('cache redis', 5);

      expect(result.results.length).toBeGreaterThan(0);
    });

    it('should retrieve validation patterns', async () => {
      const result = await agent.retrieveKnowledge('validate email', 5);

      expect(result.results.length).toBeGreaterThan(0);
    });

    it('should handle complex queries', async () => {
      const result = await agent.retrieveKnowledge(
        'how to connect to database and cache results',
        5
      );

      expect(result.results.length).toBeGreaterThan(0);
    });
  });

  describe('End-to-end workflow', () => {
    it('should support full store-then-retrieve workflow', async () => {
      // Store knowledge from a coding session
      const storeResult = await agent.storeKnowledge(`
        Implemented a rate limiter using the token bucket algorithm:

        class RateLimiter {
          constructor(maxTokens, refillRate) {
            this.maxTokens = maxTokens;
            this.tokens = maxTokens;
            this.refillRate = refillRate;
            this.lastRefill = Date.now();
          }

          tryAcquire() {
            this.refill();
            if (this.tokens > 0) {
              this.tokens--;
              return true;
            }
            return false;
          }

          refill() {
            const now = Date.now();
            const elapsed = now - this.lastRefill;
            this.tokens = Math.min(
              this.maxTokens,
              this.tokens + (elapsed / 1000) * this.refillRate
            );
            this.lastRefill = now;
          }
        }
      `);

      expect(storeResult.entitiesAdded).toBeGreaterThan(0);

      // Later, retrieve it
      const retrieveResult = await agent.retrieveKnowledge('rate limiter', 5);

      expect(retrieveResult.results.length).toBeGreaterThan(0);
      const hasRateLimiter = retrieveResult.results.some(r =>
        r.entity.name.toLowerCase().includes('rate') ||
        r.entity.name.toLowerCase().includes('limiter')
      );
      expect(hasRateLimiter).toBe(true);
    });

    it('should persist and retrieve across multiple store calls', async () => {
      // Simulate multiple sessions storing knowledge
      await agent.storeKnowledge('class PaymentGateway { charge() {} }');
      await agent.storeKnowledge('class NotificationService { send() {} }');
      await agent.storeKnowledge('class AnalyticsTracker { track() {} }');

      // Retrieve specific knowledge
      const paymentResult = await agent.retrieveKnowledge('payment', 5);
      const notificationResult = await agent.retrieveKnowledge('notification', 5);

      expect(paymentResult.results.length).toBeGreaterThan(0);
      expect(notificationResult.results.length).toBeGreaterThan(0);
    });
  });
});
