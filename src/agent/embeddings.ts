import { GoogleGenAI } from '@google/genai';

const EMBEDDING_MODEL = 'gemini-embedding-001';
const DEFAULT_DIMENSIONS = 768;

export class EmbeddingsService {
  private ai: GoogleGenAI;
  private dimensions: number;

  constructor(apiKey: string, dimensions: number = DEFAULT_DIMENSIONS) {
    this.ai = new GoogleGenAI({ apiKey });
    this.dimensions = dimensions;
  }

  async embedText(text: string): Promise<number[]> {
    try {
      const response = await this.ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: text,
        config: {
          taskType: 'RETRIEVAL_DOCUMENT',
          outputDimensionality: this.dimensions
        }
      });

      // Handle response structure
      if (response.embeddings && response.embeddings.length > 0) {
        return response.embeddings[0].values || [];
      }

      // Alternative response structure
      if ((response as any).embedding?.values) {
        return (response as any).embedding.values;
      }

      throw new Error('No embedding values in response');
    } catch (error) {
      console.error('Embedding error:', error);
      throw error;
    }
  }

  async embedQuery(query: string): Promise<number[]> {
    try {
      const response = await this.ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: query,
        config: {
          taskType: 'RETRIEVAL_QUERY',
          outputDimensionality: this.dimensions
        }
      });

      if (response.embeddings && response.embeddings.length > 0) {
        return response.embeddings[0].values || [];
      }

      if ((response as any).embedding?.values) {
        return (response as any).embedding.values;
      }

      throw new Error('No embedding values in response');
    } catch (error) {
      console.error('Query embedding error:', error);
      throw error;
    }
  }

  async embedMultiple(texts: string[]): Promise<number[][]> {
    try {
      const response = await this.ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: texts,
        config: {
          taskType: 'RETRIEVAL_DOCUMENT',
          outputDimensionality: this.dimensions
        }
      });

      if (response.embeddings) {
        return response.embeddings.map(e => e.values || []);
      }

      throw new Error('No embeddings in response');
    } catch (error) {
      console.error('Batch embedding error:', error);
      throw error;
    }
  }
}

// Factory function for optional embedding service
export function createEmbeddingsService(
  apiKey?: string,
  dimensions?: number
): EmbeddingsService | null {
  if (!apiKey) {
    return null;
  }
  return new EmbeddingsService(apiKey, dimensions);
}
