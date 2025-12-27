import { z } from 'zod';

// Tool input schemas
export const StoreKnowledgeInputSchema = z.object({
  messages: z.string().describe('Content to store as knowledge - code, patterns, decisions, etc.')
});

export const RetrieveKnowledgeInputSchema = z.object({
  query: z.string().describe('Search query to find relevant knowledge'),
  limit: z.number().optional().default(3).describe('Maximum number of results to return')
});

// Tool definitions for MCP
export const TOOLS = [
  {
    name: 'byterover-store-knowledge',
    description: `Store knowledge by extracting programming facts from content.

**Use when:**
- Learning new patterns, APIs, or architectural decisions
- Encountering error solutions or debugging techniques
- Finding reusable code patterns or utility functions
- Completing significant tasks or implementations

**Extract facts about:** Code patterns, commands, APIs, configurations, error handling, testing, deployment, security, database queries, UI components.

**Rules:**
- PRESERVE complete code/commands in triple backticks exactly as shown
- Include concise context explaining significance
- Capture implementation details, not just descriptions
- Skip trivial or widely-known information`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        messages: {
          type: 'string',
          description: 'Content to store as knowledge'
        }
      },
      required: ['messages']
    }
  },
  {
    name: 'byterover-retrieve-knowledge',
    description: `Retrieve relevant knowledge for a query.

**Use when:**
- Starting any new task or implementation to gather context
- Before making architectural decisions to understand existing patterns
- When debugging issues to check for previous solutions
- Working with unfamiliar parts of the codebase

Returns matched entities with their observations and relevance scores.`,
    inputSchema: {
      type: 'object' as const,
      properties: {
        query: {
          type: 'string',
          description: 'Search query to find relevant knowledge'
        },
        limit: {
          type: 'number',
          description: 'Maximum number of results (default: 3)'
        }
      },
      required: ['query']
    }
  }
] as const;

export type StoreKnowledgeInput = z.infer<typeof StoreKnowledgeInputSchema>;
export type RetrieveKnowledgeInput = z.infer<typeof RetrieveKnowledgeInputSchema>;
