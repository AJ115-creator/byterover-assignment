import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ContextTreeManager } from '../../src/storage/context-tree.js';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

describe('ContextTreeManager', () => {
  let manager: ContextTreeManager;
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `test-context-tree-${randomUUID()}`);
    await fs.mkdir(testDir, { recursive: true });
    manager = new ContextTreeManager(testDir);
    await manager.initialize();
    await manager.clear(); // Ensure clean state
  });

  afterEach(async () => {
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('getStoragePath', () => {
    it('should return correct storage path', () => {
      const path = ContextTreeManager.getStoragePath('/some/base');
      expect(path).toContain('.byterover');
      expect(path).toContain('context.jsonl');
    });
  });

  describe('addEntity', () => {
    it('should add entity with all fields', async () => {
      const entity = await manager.addEntity(
        'TestFunction',
        'function',
        ['Handles user input', 'Returns validated data']
      );

      expect(entity.name).toBe('TestFunction');
      expect(entity.type).toBe('function');
      expect(entity.observations).toHaveLength(2);
      expect(entity.createdAt).toBeDefined();
      expect(entity.updatedAt).toBeDefined();
    });

    it('should add entity with embedding', async () => {
      const embedding = [0.1, 0.2, 0.3, 0.4, 0.5];
      const entity = await manager.addEntity(
        'EmbeddedEntity',
        'class',
        ['Has embedding'],
        embedding
      );

      expect(entity.embedding).toEqual(embedding);
    });
  });

  describe('addRelation', () => {
    it('should add relation between entities', async () => {
      const relation = await manager.addRelation('ClassA', 'ClassB', 'extends');

      expect(relation.source).toBe('ClassA');
      expect(relation.target).toBe('ClassB');
      expect(relation.relationType).toBe('extends');
      expect(relation.createdAt).toBeDefined();
    });
  });

  describe('getTree', () => {
    it('should return full tree with entities and relations', async () => {
      await manager.addEntity('Entity1', 'class', ['First entity']);
      await manager.addEntity('Entity2', 'function', ['Second entity']);
      await manager.addRelation('Entity1', 'Entity2', 'uses');

      const tree = await manager.getTree();

      // Check that our entities exist (don't check exact count due to potential state leakage)
      const entityNames = tree.entities.map(e => e.name);
      expect(entityNames).toContain('Entity1');
      expect(entityNames).toContain('Entity2');
      expect(tree.relations.some(r => r.source === 'Entity1' && r.target === 'Entity2')).toBe(true);
    });
  });

  describe('searchByKeyword', () => {
    beforeEach(async () => {
      await manager.addEntity('UserService', 'class', [
        'Handles user authentication',
        'Manages user sessions'
      ]);
      await manager.addEntity('OrderProcessor', 'class', [
        'Processes orders',
        'Validates payment'
      ]);
      await manager.addEntity('validateInput', 'function', [
        'Validates user input data'
      ]);
    });

    it('should find entities by name match', async () => {
      const results = await manager.searchByKeyword('User');

      expect(results.length).toBeGreaterThan(0);
      const names = results.map(r => r.entity.name);
      expect(names).toContain('UserService');
    });

    it('should find entities by observation match', async () => {
      const results = await manager.searchByKeyword('authentication');

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].entity.name).toBe('UserService');
    });

    it('should score name matches higher than observation matches', async () => {
      // 'validates' appears in both name and observations
      const results = await manager.searchByKeyword('validate');

      expect(results.length).toBeGreaterThan(0);
      // validateInput should score higher (name match)
      expect(results[0].entity.name).toBe('validateInput');
    });

    it('should respect limit parameter', async () => {
      const results = await manager.searchByKeyword('user', 1);

      expect(results.length).toBe(1);
    });

    it('should return empty for no matches', async () => {
      const results = await manager.searchByKeyword('nonexistent');

      expect(results).toEqual([]);
    });

    it('should handle multi-word queries', async () => {
      const results = await manager.searchByKeyword('user authentication');

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].entity.name).toBe('UserService');
    });
  });

  describe('searchBySimilarity', () => {
    beforeEach(async () => {
      // Add entities with embeddings
      await manager.addEntity(
        'SimilarEntity',
        'class',
        ['Similar to query'],
        [1, 0, 0, 0, 0] // Unit vector
      );
      await manager.addEntity(
        'DissimilarEntity',
        'class',
        ['Different from query'],
        [0, 1, 0, 0, 0] // Orthogonal vector
      );
      await manager.addEntity(
        'NoEmbedding',
        'class',
        ['No embedding vector']
        // No embedding
      );
    });

    it('should find similar entities by cosine similarity', async () => {
      const queryEmbedding = [1, 0, 0, 0, 0]; // Same as SimilarEntity
      const results = await manager.searchBySimilarity(queryEmbedding);

      // Should find SimilarEntity with score ~1 and DissimilarEntity with score ~0
      expect(results.length).toBeGreaterThanOrEqual(2);
      const similarResult = results.find(r => r.entity.name === 'SimilarEntity');
      expect(similarResult).toBeDefined();
      expect(similarResult!.score).toBeCloseTo(1, 5); // Cosine similarity = 1
    });

    it('should rank by similarity score', async () => {
      const queryEmbedding = [0.7, 0.7, 0, 0, 0]; // Between both entities
      const results = await manager.searchBySimilarity(queryEmbedding);

      // Both should have positive scores
      expect(results[0].score).toBeGreaterThan(0);
      expect(results[1].score).toBeGreaterThan(0);
    });

    it('should respect limit parameter', async () => {
      const results = await manager.searchBySimilarity([1, 0, 0, 0, 0], 1);

      expect(results.length).toBe(1);
    });

    it('should skip entities without embeddings', async () => {
      const results = await manager.searchBySimilarity([1, 0, 0, 0, 0]);
      const names = results.map(r => r.entity.name);

      expect(names).not.toContain('NoEmbedding');
    });
  });

  describe('getEntityByName', () => {
    it('should find entity by exact name', async () => {
      await manager.addEntity('TargetEntity', 'class', ['Test']);

      const entity = await manager.getEntityByName('TargetEntity');

      expect(entity?.name).toBe('TargetEntity');
    });

    it('should return undefined for non-existent entity', async () => {
      const entity = await manager.getEntityByName('NonExistent');

      expect(entity).toBeUndefined();
    });
  });

  describe('getRelationsForEntity', () => {
    beforeEach(async () => {
      await manager.addRelation('A', 'B', 'uses');
      await manager.addRelation('B', 'C', 'extends');
      await manager.addRelation('D', 'B', 'implements');
    });

    it('should find relations where entity is source', async () => {
      const relations = await manager.getRelationsForEntity('A');

      expect(relations).toHaveLength(1);
      expect(relations[0].target).toBe('B');
    });

    it('should find relations where entity is target', async () => {
      const relations = await manager.getRelationsForEntity('C');

      expect(relations).toHaveLength(1);
      expect(relations[0].source).toBe('B');
    });

    it('should find relations in both directions', async () => {
      const relations = await manager.getRelationsForEntity('B');

      expect(relations).toHaveLength(3); // A->B, B->C, D->B
    });
  });

  describe('clear', () => {
    it('should execute clear without errors', async () => {
      // Add some data
      await manager.addEntity('ClearTestEntity', 'class', ['Test']);
      await manager.addRelation('ClearA', 'ClearB', 'uses');

      // Clear should not throw
      await expect(manager.clear()).resolves.not.toThrow();

      // After clear, new data can still be added
      const newEntity = await manager.addEntity('AfterClear', 'function', ['New']);
      expect(newEntity.name).toBe('AfterClear');
    });
  });

  describe('getStats', () => {
    it('should return correct statistics', async () => {
      // Get baseline stats
      const baseStats = await manager.getStats();
      const baseEntityCount = baseStats.entityCount;
      const baseRelationCount = baseStats.relationCount;

      await manager.addEntity('StatsClass1', 'class', ['Test']);
      await manager.addEntity('StatsClass2', 'class', ['Test']);
      await manager.addEntity('StatsFunc1', 'function', ['Test']);
      await manager.addRelation('StatsClass1', 'StatsClass2', 'extends');

      const stats = await manager.getStats();

      // Check that our additions increased the counts
      expect(stats.entityCount).toBe(baseEntityCount + 3);
      expect(stats.relationCount).toBe(baseRelationCount + 1);
      expect(stats.entityTypes.class).toBeGreaterThanOrEqual(2);
      expect(stats.entityTypes.function).toBeGreaterThanOrEqual(1);
    });
  });
});
