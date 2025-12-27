import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema
} from '@modelcontextprotocol/sdk/types.js';
import { ContextCaptureAgent, getAgent } from '../agent/context-agent.js';
import { TOOLS, StoreKnowledgeInputSchema, RetrieveKnowledgeInputSchema } from './tools.js';

export async function createMcpServer(): Promise<Server> {
  const server = new Server(
    {
      name: 'byterover-mcp',
      version: '1.0.0'
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  // Get or create agent instance
  const agent = getAgent();
  await agent.initialize();

  // List tools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: TOOLS.map(tool => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema
      }))
    };
  });

  // Call tool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      switch (name) {
        case 'byterover-store-knowledge': {
          const input = StoreKnowledgeInputSchema.parse(args);
          const result = await agent.storeKnowledge(input.messages);

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  success: true,
                  message: `Stored ${result.entitiesAdded} entities and ${result.relationsAdded} relations`,
                  entities: result.entities
                }, null, 2)
              }
            ]
          };
        }

        case 'byterover-retrieve-knowledge': {
          const input = RetrieveKnowledgeInputSchema.parse(args);
          const result = await agent.retrieveKnowledge(input.query, input.limit);

          if (result.results.length === 0) {
            return {
              content: [
                {
                  type: 'text',
                  text: JSON.stringify({
                    success: true,
                    message: 'No matching knowledge found',
                    query: result.query,
                    results: []
                  }, null, 2)
                }
              ]
            };
          }

          const formattedResults = result.results.map(r => ({
            name: r.entity.name,
            type: r.entity.type,
            score: Math.round(r.score * 100) / 100,
            observations: r.matchedObservations.length > 0
              ? r.matchedObservations
              : r.entity.observations.slice(0, 3)
          }));

          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  success: true,
                  query: result.query,
                  method: result.method,
                  results: formattedResults
                }, null, 2)
              }
            ]
          };
        }

        default:
          return {
            content: [
              {
                type: 'text',
                text: `Unknown tool: ${name}`
              }
            ],
            isError: true
          };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${errorMessage}`
          }
        ],
        isError: true
      };
    }
  });

  return server;
}

export async function startMcpServer(): Promise<void> {
  const server = await createMcpServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);

  // Log to stderr so it doesn't interfere with stdio transport
  console.error('ByteRover MCP Server started');
  console.error(`Storage: ${getAgent().getStoragePath()}`);
  console.error(`Embeddings: ${getAgent().hasEmbeddings() ? 'enabled' : 'disabled (set GOOGLE_API_KEY)'}`);
}
