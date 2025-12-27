import { GoogleGenAI } from '@google/genai';
import { ExtractionResultSchema, ExtractionResult } from '../storage/types.js';

const EXTRACTION_MODEL = 'gemini-2.5-flash';

const EXTRACTION_PROMPT = `You are a programming knowledge extractor. Analyze the following content and extract:

1. **Entities**: Functions, classes, files, concepts, patterns, decisions, variables, modules, APIs, or configs mentioned.
2. **Relations**: How entities relate to each other (uses, implements, depends_on, extends, calls, contains, etc.)

Rules:
- Extract only meaningful programming entities, not generic words
- Keep observations concise and factual
- Create relations only between extracted entities
- Focus on technical/architectural knowledge

Return JSON with this exact structure:
{
  "entities": [
    {"name": "EntityName", "type": "class|function|file|concept|pattern|decision|variable|module|api|config", "observations": ["fact1", "fact2"]}
  ],
  "relations": [
    {"source": "Entity1", "target": "Entity2", "relationType": "uses|implements|depends_on|extends|calls|contains"}
  ]
}

Content to analyze:
`;

// Gemini-compatible schema (without additionalProperties)
const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    entities: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: ['function', 'class', 'file', 'concept', 'pattern', 'decision', 'variable', 'module', 'api', 'config'] },
          observations: { type: 'array', items: { type: 'string' } }
        },
        required: ['name', 'type', 'observations']
      }
    },
    relations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          source: { type: 'string' },
          target: { type: 'string' },
          relationType: { type: 'string' }
        },
        required: ['source', 'target', 'relationType']
      }
    }
  },
  required: ['entities', 'relations']
};

export class EntityExtractor {
  private ai: GoogleGenAI;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async extract(content: string): Promise<ExtractionResult> {
    try {
      const response = await this.ai.models.generateContent({
        model: EXTRACTION_MODEL,
        contents: EXTRACTION_PROMPT + content,
        config: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA as any
        }
      });

      // Parse response text as JSON
      const text = response.text || '';
      if (!text) {
        console.error('Empty response from Gemini, using fallback');
        return new FallbackExtractor().extract(content);
      }

      const parsed = JSON.parse(text);
      return ExtractionResultSchema.parse(parsed);
    } catch (error) {
      // Fallback to regex extraction on any error
      console.error('Gemini extraction failed, using fallback extractor');
      return new FallbackExtractor().extract(content);
    }
  }
}

// Simple regex-based fallback extractor (no API needed)
export class FallbackExtractor {
  private commonWords = new Set([
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
    'should', 'may', 'might', 'must', 'shall', 'can', 'need', 'dare',
    'ought', 'used', 'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by',
    'from', 'as', 'into', 'through', 'during', 'before', 'after', 'above',
    'below', 'between', 'under', 'again', 'further', 'then', 'once',
    'handles', 'uses', 'creates', 'returns', 'calls', 'validates', 'checks'
  ]);

  extract(content: string): ExtractionResult {
    const entities: ExtractionResult['entities'] = [];
    const relations: ExtractionResult['relations'] = [];

    // Extract function definitions (code patterns)
    const funcMatches = content.matchAll(/(?:function|const|let|var)\s+([A-Za-z_]\w+)\s*(?:=\s*(?:async\s*)?\(|[\(<])/g);
    for (const match of funcMatches) {
      if (!this.commonWords.has(match[1].toLowerCase())) {
        entities.push({
          name: match[1],
          type: 'function',
          observations: [`Function defined in content`]
        });
      }
    }

    // Extract class definitions (must be followed by { or extends)
    const classMatches = content.matchAll(/\bclass\s+([A-Z][A-Za-z0-9_]*)\s*(?:\{|extends|implements)/g);
    for (const match of classMatches) {
      entities.push({
        name: match[1],
        type: 'class',
        observations: [`Class definition`]
      });
    }

    // Extract PascalCase words as potential classes/components (min 2 uppercase letters)
    const pascalMatches = content.matchAll(/\b([A-Z][a-z]+(?:[A-Z][a-z]+)+)\b/g);
    for (const match of pascalMatches) {
      if (!this.commonWords.has(match[1].toLowerCase()) && match[1].length > 3) {
        entities.push({
          name: match[1],
          type: 'class',
          observations: [`Referenced entity`]
        });
      }
    }

    // Extract imports
    const importMatches = content.matchAll(/import\s+(?:{[^}]+}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g);
    for (const match of importMatches) {
      entities.push({
        name: match[1],
        type: 'module',
        observations: [`Imported module`]
      });
    }

    // Extract file paths
    const pathMatches = content.matchAll(/(?:\.\/|\.\.\/|src\/|lib\/)[\w\-\/]+\.(?:ts|js|tsx|jsx)/g);
    for (const match of pathMatches) {
      entities.push({
        name: match[0],
        type: 'file',
        observations: [`File reference`]
      });
    }

    // Extract library/package names in quotes
    const libMatches = content.matchAll(/['"](@?[\w\-\/]+)['"](?:\s+library|\s+package)?/g);
    for (const match of libMatches) {
      if (match[1].length > 2 && !match[1].startsWith('.')) {
        entities.push({
          name: match[1],
          type: 'module',
          observations: [`Library/package reference`]
        });
      }
    }

    // Dedupe by name
    const seen = new Set<string>();
    const dedupedEntities = entities.filter(e => {
      const key = e.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return { entities: dedupedEntities, relations };
  }
}

// Factory function
export function createExtractor(apiKey?: string): EntityExtractor | FallbackExtractor {
  if (apiKey) {
    return new EntityExtractor(apiKey);
  }
  return new FallbackExtractor();
}
