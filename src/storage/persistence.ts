import { promises as fs } from 'fs';
import { dirname } from 'path';
import { ContextTree, ContextTreeSchema, Entity, Relation } from './types.js';

const DEFAULT_CONTEXT_TREE: ContextTree = {
  entities: [],
  relations: []
};

export class Persistence {
  private filePath: string;
  private cache: ContextTree | null = null;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  async ensureDirectory(): Promise<void> {
    const dir = dirname(this.filePath);
    try {
      await fs.mkdir(dir, { recursive: true });
    } catch (error) {
      // Directory might already exist
    }
  }

  async load(): Promise<ContextTree> {
    if (this.cache) {
      return this.cache;
    }

    try {
      const content = await fs.readFile(this.filePath, 'utf-8');
      const lines = content.trim().split('\n').filter(line => line.length > 0);

      if (lines.length === 0) {
        this.cache = { ...DEFAULT_CONTEXT_TREE };
        return this.cache;
      }

      // JSONL format: each line is a JSON object
      // First line: metadata/entities array
      // Second line: relations array
      const entities: Entity[] = [];
      const relations: Relation[] = [];

      for (const line of lines) {
        try {
          const parsed = JSON.parse(line);
          if (parsed.type === 'entity') {
            entities.push(parsed.data);
          } else if (parsed.type === 'relation') {
            relations.push(parsed.data);
          }
        } catch {
          // Skip malformed lines
        }
      }

      this.cache = ContextTreeSchema.parse({ entities, relations });
      return this.cache;
    } catch (error) {
      // File doesn't exist or is empty
      this.cache = { ...DEFAULT_CONTEXT_TREE };
      return this.cache;
    }
  }

  async save(tree: ContextTree): Promise<void> {
    await this.ensureDirectory();

    const lines: string[] = [];

    // Write entities
    for (const entity of tree.entities) {
      lines.push(JSON.stringify({ type: 'entity', data: entity }));
    }

    // Write relations
    for (const relation of tree.relations) {
      lines.push(JSON.stringify({ type: 'relation', data: relation }));
    }

    await fs.writeFile(this.filePath, lines.join('\n') + '\n', 'utf-8');
    this.cache = tree;
  }

  async addEntity(entity: Entity): Promise<void> {
    const tree = await this.load();
    const existingIndex = tree.entities.findIndex(e => e.name === entity.name);

    if (existingIndex >= 0) {
      // Merge observations
      const existing = tree.entities[existingIndex];
      const mergedObservations = [...new Set([...existing.observations, ...entity.observations])];
      tree.entities[existingIndex] = {
        ...existing,
        observations: mergedObservations,
        embedding: entity.embedding || existing.embedding,
        updatedAt: new Date().toISOString()
      };
    } else {
      tree.entities.push(entity);
    }

    await this.save(tree);
  }

  async addRelation(relation: Relation): Promise<void> {
    const tree = await this.load();

    // Check for duplicate
    const exists = tree.relations.some(
      r => r.source === relation.source &&
           r.target === relation.target &&
           r.relationType === relation.relationType
    );

    if (!exists) {
      tree.relations.push(relation);
      await this.save(tree);
    }
  }

  async getEntities(): Promise<Entity[]> {
    const tree = await this.load();
    return tree.entities;
  }

  async getRelations(): Promise<Relation[]> {
    const tree = await this.load();
    return tree.relations;
  }

  async clear(): Promise<void> {
    this.cache = { ...DEFAULT_CONTEXT_TREE };
    await this.save(this.cache);
  }

  invalidateCache(): void {
    this.cache = null;
  }
}
