import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ContextCaptureAgent, resetAgent } from '../../src/agent/context-agent.js';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

describe('ContextCaptureAgent Integration', () => {
  let agent: ContextCaptureAgent;
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `test-agent-${randomUUID()}`);
    await fs.mkdir(testDir, { recursive: true });
    resetAgent();
    agent = new ContextCaptureAgent({
      basePath: testDir,
      // No API key - uses fallback extractor
    });
    await agent.initialize();
    await agent.clear(); // Ensure clean state
  });

  afterEach(async () => {
    resetAgent();
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('storeKnowledge', () => {
    it('should extract and store entities from code', async () => {
      const content = `
        class UserService {
          async authenticate(username, password) {
            return this.validateCredentials(username, password);
          }
        }
      `;

      const result = await agent.storeKnowledge(content);

      expect(result.entitiesAdded).toBeGreaterThan(0);
      expect(result.entities).toContain('UserService');
    });

    it('should store entities from natural language description', async () => {
      const content = `
        The AuthController uses the UserService to handle login requests.
        It validates tokens using the JwtValidator component.
      `;

      const result = await agent.storeKnowledge(content);

      expect(result.entitiesAdded).toBeGreaterThan(0);
      const names = result.entities.map(n => n.toLowerCase());
      expect(names).toContain('authcontroller');
    });

    it('should handle empty content gracefully', async () => {
      const result = await agent.storeKnowledge('');

      expect(result.entitiesAdded).toBe(0);
      expect(result.relationsAdded).toBe(0);
    });

    it('should accumulate entities across multiple stores', async () => {
      await agent.storeKnowledge('class ServiceA { }');
      await agent.storeKnowledge('class ServiceB { }');

      const tree = await agent.getTree();

      expect(tree.entities.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('retrieveKnowledge', () => {
    beforeEach(async () => {
      await agent.storeKnowledge(`
        class UserRepository {
          findById(id) { return this.db.find(id); }
          save(user) { return this.db.insert(user); }
        }
      `);
      await agent.storeKnowledge(`
        class OrderService {
          processOrder(order) { return this.validate(order); }
          cancelOrder(orderId) { return this.refund(orderId); }
        }
      `);
    });

    it('should retrieve relevant entities by keyword', async () => {
      const result = await agent.retrieveKnowledge('user');

      expect(result.method).toBe('keyword'); // No API key = keyword search
      expect(result.results.length).toBeGreaterThan(0);

      const names = result.results.map(r => r.entity.name.toLowerCase());
      expect(names.some(n => n.includes('user'))).toBe(true);
    });

    it('should retrieve entities matching observations', async () => {
      const result = await agent.retrieveKnowledge('order');

      expect(result.results.length).toBeGreaterThan(0);
    });

    it('should respect limit parameter', async () => {
      const result = await agent.retrieveKnowledge('service', 1);

      expect(result.results.length).toBeLessThanOrEqual(1);
    });

    it('should return empty results for non-matching query', async () => {
      const result = await agent.retrieveKnowledge('nonexistent12345');

      expect(result.results).toEqual([]);
    });
  });

  describe('getTree', () => {
    it('should return complete tree structure', async () => {
      await agent.storeKnowledge('class TestClass { method() {} }');

      const tree = await agent.getTree();

      expect(tree).toHaveProperty('entities');
      expect(tree).toHaveProperty('relations');
      expect(Array.isArray(tree.entities)).toBe(true);
      expect(Array.isArray(tree.relations)).toBe(true);
    });
  });

  describe('getStats', () => {
    it('should return accurate statistics', async () => {
      await agent.storeKnowledge(`
        class ClassOne { }
        class ClassTwo { }
        function helperFunction() { }
      `);

      const stats = await agent.getStats();

      expect(stats.entityCount).toBeGreaterThan(0);
      expect(typeof stats.relationCount).toBe('number');
      expect(typeof stats.entityTypes).toBe('object');
    });
  });

  describe('clear', () => {
    it('should execute clear without errors', async () => {
      await agent.storeKnowledge('class ClearTestClass { }');

      // Clear should not throw
      await expect(agent.clear()).resolves.not.toThrow();

      // After clear, can still store new knowledge
      const result = await agent.storeKnowledge('class AfterClearClass { }');
      expect(result.entitiesAdded).toBeGreaterThan(0);
    });
  });

  describe('hasEmbeddings', () => {
    it('should return false without API key', () => {
      expect(agent.hasEmbeddings()).toBe(false);
    });
  });

  describe('getStoragePath', () => {
    it('should return storage path string', () => {
      const path = agent.getStoragePath();

      expect(typeof path).toBe('string');
      expect(path).toContain('.byterover');
    });
  });
});
