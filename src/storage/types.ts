import { z } from 'zod';

// Entity types for the context tree
export const EntityTypeEnum = z.enum([
  'function',
  'class',
  'file',
  'concept',
  'pattern',
  'decision',
  'variable',
  'module',
  'api',
  'config'
]);

export type EntityType = z.infer<typeof EntityTypeEnum>;

// Entity schema
export const EntitySchema = z.object({
  name: z.string().min(1),
  type: EntityTypeEnum,
  observations: z.array(z.string()),
  embedding: z.array(z.number()).optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export type Entity = z.infer<typeof EntitySchema>;

// Relation schema
export const RelationSchema = z.object({
  source: z.string().min(1),
  target: z.string().min(1),
  relationType: z.string().min(1),
  createdAt: z.string().datetime()
});

export type Relation = z.infer<typeof RelationSchema>;

// Context tree schema
export const ContextTreeSchema = z.object({
  entities: z.array(EntitySchema),
  relations: z.array(RelationSchema)
});

export type ContextTree = z.infer<typeof ContextTreeSchema>;

// Extraction result schema (from Gemini)
export const ExtractionResultSchema = z.object({
  entities: z.array(z.object({
    name: z.string().describe('Entity name (function, class, file, concept)'),
    type: EntityTypeEnum,
    observations: z.array(z.string().describe('Key facts about this entity'))
  })),
  relations: z.array(z.object({
    source: z.string(),
    target: z.string(),
    relationType: z.string().describe("e.g., 'uses', 'implements', 'depends_on'")
  }))
});

export type ExtractionResult = z.infer<typeof ExtractionResultSchema>;

// Search result type
export interface SearchResult {
  entity: Entity;
  score: number;
  matchedObservations: string[];
}

// Config type
export interface Config {
  storagePath: string;
  googleApiKey?: string;
  embeddingDimensions: number;
}
