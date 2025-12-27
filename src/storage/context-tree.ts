import { join } from 'path';
import { Persistence } from './persistence.js';
import { Entity, Relation, ContextTree, SearchResult, EntityType } from './types.js';

const DEFAULT_STORAGE_DIR = '.byterover';
const DEFAULT_CONTEXT_FILE = 'context.jsonl';

export class ContextTreeManager {
  private persistence: Persistence;

  constructor(basePath: string = process.cwd()) {
    const storagePath = join(basePath, DEFAULT_STORAGE_DIR, DEFAULT_CONTEXT_FILE);
    this.persistence = new Persistence(storagePath);
  }

  static getStoragePath(basePath: string = process.cwd()): string {
    return join(basePath, DEFAULT_STORAGE_DIR, DEFAULT_CONTEXT_FILE);
  }

  async initialize(): Promise<void> {
    await this.persistence.ensureDirectory();
    await this.persistence.load();
  }

  async addEntity(
    name: string,
    type: EntityType,
    observations: string[],
    embedding?: number[]
  ): Promise<Entity> {
    const now = new Date().toISOString();
    const entity: Entity = {
      name,
      type,
      observations,
      embedding,
      createdAt: now,
      updatedAt: now
    };

    await this.persistence.addEntity(entity);
    return entity;
  }

  async addRelation(
    source: string,
    target: string,
    relationType: string
  ): Promise<Relation> {
    const relation: Relation = {
      source,
      target,
      relationType,
      createdAt: new Date().toISOString()
    };

    await this.persistence.addRelation(relation);
    return relation;
  }

  async getTree(): Promise<ContextTree> {
    return this.persistence.load();
  }

  async searchByKeyword(query: string, limit: number = 5): Promise<SearchResult[]> {
    const entities = await this.persistence.getEntities();
    const queryLower = query.toLowerCase();
    const queryTerms = queryLower.split(/\s+/).filter(t => t.length > 0);

    const results: SearchResult[] = [];

    for (const entity of entities) {
      let score = 0;
      const matchedObservations: string[] = [];

      // Check entity name
      const nameLower = entity.name.toLowerCase();
      for (const term of queryTerms) {
        if (nameLower.includes(term)) {
          score += 2; // Higher weight for name match
        }
      }

      // Check observations
      for (const obs of entity.observations) {
        const obsLower = obs.toLowerCase();
        let obsMatches = false;
        for (const term of queryTerms) {
          if (obsLower.includes(term)) {
            score += 1;
            obsMatches = true;
          }
        }
        if (obsMatches) {
          matchedObservations.push(obs);
        }
      }

      // Check entity type
      if (entity.type.toLowerCase().includes(queryLower)) {
        score += 0.5;
      }

      if (score > 0) {
        results.push({ entity, score, matchedObservations });
      }
    }

    // Sort by score descending
    results.sort((a, b) => b.score - a.score);

    return results.slice(0, limit);
  }

  async searchBySimilarity(
    queryEmbedding: number[],
    limit: number = 5
  ): Promise<SearchResult[]> {
    const entities = await this.persistence.getEntities();
    const results: SearchResult[] = [];

    for (const entity of entities) {
      if (!entity.embedding) continue;

      const score = this.cosineSimilarity(queryEmbedding, entity.embedding);
      results.push({
        entity,
        score,
        matchedObservations: entity.observations.slice(0, 3) // Top 3 observations
      });
    }

    // Sort by similarity descending
    results.sort((a, b) => b.score - a.score);

    return results.slice(0, limit);
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    if (denominator === 0) return 0;

    return dotProduct / denominator;
  }

  async getEntityByName(name: string): Promise<Entity | undefined> {
    const entities = await this.persistence.getEntities();
    return entities.find(e => e.name === name);
  }

  async getRelationsForEntity(entityName: string): Promise<Relation[]> {
    const relations = await this.persistence.getRelations();
    return relations.filter(
      r => r.source === entityName || r.target === entityName
    );
  }

  async clear(): Promise<void> {
    await this.persistence.clear();
  }

  async getStats(): Promise<{
    entityCount: number;
    relationCount: number;
    entityTypes: Record<string, number>;
  }> {
    const tree = await this.getTree();
    const entityTypes: Record<string, number> = {};

    for (const entity of tree.entities) {
      entityTypes[entity.type] = (entityTypes[entity.type] || 0) + 1;
    }

    return {
      entityCount: tree.entities.length,
      relationCount: tree.relations.length,
      entityTypes
    };
  }
}
