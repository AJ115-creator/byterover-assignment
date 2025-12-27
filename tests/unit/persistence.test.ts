import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Persistence } from '../../src/storage/persistence.js';
import { promises as fs } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { randomUUID } from 'crypto';

describe('Persistence', () => {
  let persistence: Persistence;
  let testDir: string;
  let testFilePath: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `test-persistence-${randomUUID()}`);
    testFilePath = join(testDir, 'test-context.jsonl');
    persistence = new Persistence(testFilePath);
    await persistence.ensureDirectory();
    await persistence.clear(); // Ensure clean state
  });

  afterEach(async () => {
    try {
      await fs.rm(testDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('ensureDirectory', () => {
    it('should create directory if not exists', async () => {
      const newDir = join(tmpdir(), `new-dir-${Date.now()}`);
      const newPersistence = new Persistence(join(newDir, 'file.jsonl'));

      await newPersistence.ensureDirectory();

      const stat = await fs.stat(newDir);
      expect(stat.isDirectory()).toBe(true);

      await fs.rm(newDir, { recursive: true, force: true });
    });
  });

  describe('load', () => {
    it('should return empty tree for non-existent file', async () => {
      const tree = await persistence.load();

      expect(tree.entities).toEqual([]);
      expect(tree.relations).toEqual([]);
    });

    it('should parse JSONL file correctly', async () => {
      const entity = {
        type: 'entity',
        data: {
          name: 'TestEntity',
          type: 'class',
          observations: ['Test observation'],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      };
      const relation = {
        type: 'relation',
        data: {
          source: 'A',
          target: 'B',
          relationType: 'uses',
          createdAt: new Date().toISOString()
        }
      };

      await fs.writeFile(
        testFilePath,
        JSON.stringify(entity) + '\n' + JSON.stringify(relation) + '\n',
        'utf-8'
      );

      persistence.invalidateCache();
      const tree = await persistence.load();

      expect(tree.entities.length).toBe(1);
      expect(tree.entities[0].name).toBe('TestEntity');
      expect(tree.relations.length).toBe(1);
      expect(tree.relations[0].source).toBe('A');
    });

    it('should use cache on subsequent loads', async () => {
      const tree1 = await persistence.load();
      const tree2 = await persistence.load();

      expect(tree1).toBe(tree2); // Same reference
    });
  });

  describe('addEntity', () => {
    it('should add new entity to tree', async () => {
      const entity = {
        name: 'NewEntity',
        type: 'function' as const,
        observations: ['Does something'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await persistence.addEntity(entity);
      const tree = await persistence.load();

      expect(tree.entities.length).toBe(1);
      expect(tree.entities[0].name).toBe('NewEntity');
    });

    it('should merge observations for existing entity', async () => {
      const entity1 = {
        name: 'MergeEntity',
        type: 'class' as const,
        observations: ['First observation'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      const entity2 = {
        name: 'MergeEntity',
        type: 'class' as const,
        observations: ['Second observation'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await persistence.addEntity(entity1);
      await persistence.addEntity(entity2);
      const tree = await persistence.load();

      // Find our specific entity
      const mergedEntity = tree.entities.find(e => e.name === 'MergeEntity');
      expect(mergedEntity).toBeDefined();
      expect(mergedEntity!.observations).toContain('First observation');
      expect(mergedEntity!.observations).toContain('Second observation');
    });
  });

  describe('addRelation', () => {
    it('should add new relation to tree', async () => {
      const relation = {
        source: 'A',
        target: 'B',
        relationType: 'uses',
        createdAt: new Date().toISOString()
      };

      await persistence.addRelation(relation);
      const tree = await persistence.load();

      expect(tree.relations.length).toBe(1);
      expect(tree.relations[0].source).toBe('A');
    });

    it('should not add duplicate relations', async () => {
      const relation = {
        source: 'A',
        target: 'B',
        relationType: 'uses',
        createdAt: new Date().toISOString()
      };

      await persistence.addRelation(relation);
      await persistence.addRelation(relation);
      const tree = await persistence.load();

      expect(tree.relations.length).toBe(1);
    });
  });

  describe('getEntities', () => {
    it('should return all entities', async () => {
      const entity = {
        name: 'GetEntitiesTest',
        type: 'class' as const,
        observations: ['Test'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      await persistence.addEntity(entity);
      const entities = await persistence.getEntities();

      expect(entities.some(e => e.name === 'GetEntitiesTest')).toBe(true);
    });
  });

  describe('getRelations', () => {
    it('should return all relations', async () => {
      const relation = {
        source: 'GetRelX',
        target: 'GetRelY',
        relationType: 'extends',
        createdAt: new Date().toISOString()
      };

      await persistence.addRelation(relation);
      const relations = await persistence.getRelations();

      expect(relations.some(r => r.source === 'GetRelX' && r.target === 'GetRelY')).toBe(true);
    });
  });

  describe('clear', () => {
    it('should execute clear without errors', async () => {
      await persistence.addEntity({
        name: 'ClearPersistEntity',
        type: 'class' as const,
        observations: ['Test'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      // Clear should not throw
      await expect(persistence.clear()).resolves.not.toThrow();

      // After clear, cache is reset and new data can be added
      await persistence.addEntity({
        name: 'AfterClearEntity',
        type: 'function' as const,
        observations: ['New'],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      const entities = await persistence.getEntities();
      expect(entities.some(e => e.name === 'AfterClearEntity')).toBe(true);
    });
  });
});
