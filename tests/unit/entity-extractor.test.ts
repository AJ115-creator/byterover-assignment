import { describe, it, expect } from 'vitest';
import { FallbackExtractor } from '../../src/agent/entity-extractor.js';

describe('FallbackExtractor', () => {
  const extractor = new FallbackExtractor();

  describe('extract', () => {
    it('should extract function definitions', () => {
      const content = `
        function calculateTotal(items) {
          return items.reduce((sum, item) => sum + item.price, 0);
        }
        const processOrder = async (order) => {};
      `;

      const result = extractor.extract(content);

      expect(result.entities).toContainEqual(
        expect.objectContaining({
          name: 'calculateTotal',
          type: 'function'
        })
      );
      expect(result.entities).toContainEqual(
        expect.objectContaining({
          name: 'processOrder',
          type: 'function'
        })
      );
    });

    it('should extract class definitions', () => {
      const content = `
        class UserService {
          constructor() {}
        }
        class OrderProcessor extends BaseProcessor {
          process() {}
        }
      `;

      const result = extractor.extract(content);

      expect(result.entities).toContainEqual(
        expect.objectContaining({
          name: 'UserService',
          type: 'class'
        })
      );
      expect(result.entities).toContainEqual(
        expect.objectContaining({
          name: 'OrderProcessor',
          type: 'class'
        })
      );
    });

    it('should extract PascalCase entities', () => {
      const content = `
        The ContextTreeManager handles persistence.
        Use EmbeddingsService for semantic search.
      `;

      const result = extractor.extract(content);
      const names = result.entities.map(e => e.name);

      expect(names).toContain('ContextTreeManager');
      expect(names).toContain('EmbeddingsService');
    });

    it('should extract import statements', () => {
      const content = `
        import { GoogleGenAI } from '@google/genai';
        import express from 'express';
        import { z } from 'zod';
      `;

      const result = extractor.extract(content);
      const names = result.entities.map(e => e.name);

      expect(names).toContain('@google/genai');
      expect(names).toContain('express');
      expect(names).toContain('zod');
    });

    it('should extract file paths', () => {
      const content = `
        Import from ./storage/types.ts
        Check src/agent/embeddings.ts for implementation
      `;

      const result = extractor.extract(content);
      const names = result.entities.map(e => e.name);

      expect(names).toContain('./storage/types.ts');
      expect(names).toContain('src/agent/embeddings.ts');
    });

    it('should deduplicate entities by name', () => {
      const content = `
        class UserService {
          constructor() {}
        }
        The UserService handles authentication.
      `;

      const result = extractor.extract(content);
      const userServices = result.entities.filter(
        e => e.name.toLowerCase() === 'userservice'
      );

      expect(userServices.length).toBe(1);
    });

    it('should filter out common words', () => {
      const content = `
        The function handles data processing.
        It uses the API to create new records.
      `;

      const result = extractor.extract(content);
      const names = result.entities.map(e => e.name.toLowerCase());

      expect(names).not.toContain('the');
      expect(names).not.toContain('handles');
      expect(names).not.toContain('uses');
    });

    it('should return empty arrays for content with no entities', () => {
      const content = 'Just some plain text with no code patterns.';

      const result = extractor.extract(content);

      expect(result.entities).toEqual([]);
      expect(result.relations).toEqual([]);
    });
  });
});
