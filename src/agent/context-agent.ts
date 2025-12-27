import { ContextTreeManager } from '../storage/context-tree.js';
import { SearchResult, EntityType } from '../storage/types.js';
import { EmbeddingsService, createEmbeddingsService } from './embeddings.js';
import { EntityExtractor, FallbackExtractor, createExtractor } from './entity-extractor.js';

export interface AgentConfig {
  basePath?: string;
  googleApiKey?: string;
  embeddingDimensions?: number;
}

export interface StoreResult {
  entitiesAdded: number;
  relationsAdded: number;
  entities: string[];
}

export interface RetrieveResult {
  results: SearchResult[];
  query: string;
  method: 'semantic' | 'keyword';
}

export class ContextCaptureAgent {
  private treeManager: ContextTreeManager;
  private embeddings: EmbeddingsService | null;
  private extractor: EntityExtractor | FallbackExtractor;
  private apiKey?: string;

  constructor(config: AgentConfig = {}) {
    const basePath = config.basePath || process.cwd();
    this.apiKey = config.googleApiKey || process.env.GOOGLE_API_KEY;

    this.treeManager = new ContextTreeManager(basePath);
    this.embeddings = createEmbeddingsService(this.apiKey, config.embeddingDimensions);
    this.extractor = createExtractor(this.apiKey);
  }

  async initialize(): Promise<void> {
    await this.treeManager.initialize();
  }

  async storeKnowledge(content: string): Promise<StoreResult> {
    // Extract entities and relations from content
    const extracted = await this.extractor.extract(content);

    let entitiesAdded = 0;
    let relationsAdded = 0;
    const entityNames: string[] = [];

    // Store entities with optional embeddings
    for (const entity of extracted.entities) {
      try {
        let embedding: number[] | undefined;

        // Generate embedding if service available
        if (this.embeddings) {
          const textToEmbed = `${entity.name}: ${entity.observations.join('. ')}`;
          embedding = await this.embeddings.embedText(textToEmbed);
        }

        await this.treeManager.addEntity(
          entity.name,
          entity.type as EntityType,
          entity.observations,
          embedding
        );

        entitiesAdded++;
        entityNames.push(entity.name);
      } catch (error) {
        console.error(`Failed to store entity ${entity.name}:`, error);
      }
    }

    // Store relations
    for (const relation of extracted.relations) {
      try {
        await this.treeManager.addRelation(
          relation.source,
          relation.target,
          relation.relationType
        );
        relationsAdded++;
      } catch (error) {
        console.error(`Failed to store relation:`, error);
      }
    }

    return {
      entitiesAdded,
      relationsAdded,
      entities: entityNames
    };
  }

  async retrieveKnowledge(query: string, limit: number = 3): Promise<RetrieveResult> {
    // Try semantic search first if embeddings available
    if (this.embeddings) {
      try {
        const queryEmbedding = await this.embeddings.embedQuery(query);
        const results = await this.treeManager.searchBySimilarity(queryEmbedding, limit);

        if (results.length > 0) {
          return {
            results,
            query,
            method: 'semantic'
          };
        }
      } catch (error) {
        console.error('Semantic search failed, falling back to keyword:', error);
      }
    }

    // Fallback to keyword search
    const results = await this.treeManager.searchByKeyword(query, limit);
    return {
      results,
      query,
      method: 'keyword'
    };
  }

  async getTree() {
    return this.treeManager.getTree();
  }

  async getStats() {
    return this.treeManager.getStats();
  }

  async clear() {
    return this.treeManager.clear();
  }

  hasEmbeddings(): boolean {
    return this.embeddings !== null;
  }

  getStoragePath(): string {
    return ContextTreeManager.getStoragePath();
  }
}

// Singleton instance for MCP server
let agentInstance: ContextCaptureAgent | null = null;

export function getAgent(config?: AgentConfig): ContextCaptureAgent {
  if (!agentInstance) {
    agentInstance = new ContextCaptureAgent(config);
  }
  return agentInstance;
}

export function resetAgent(): void {
  agentInstance = null;
}
