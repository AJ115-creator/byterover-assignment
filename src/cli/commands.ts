import { Command } from 'commander';
import { promises as fs } from 'fs';
import { join } from 'path';
import { ContextCaptureAgent } from '../agent/context-agent.js';
import { startMcpServer } from '../mcp/server.js';

const BYTEROVER_DIR = '.byterover';

export function createCli(): Command {
  const program = new Command();

  program
    .name('context-capture')
    .description('Context Capture Agent CLI - Store and retrieve programming knowledge')
    .version('1.0.0');

  // Init command
  program
    .command('init')
    .description('Initialize .byterover/ directory in current project')
    .action(async () => {
      try {
        const dir = join(process.cwd(), BYTEROVER_DIR);
        await fs.mkdir(dir, { recursive: true });

        const contextFile = join(dir, 'context.jsonl');
        try {
          await fs.access(contextFile);
          console.log('Context file already exists');
        } catch {
          await fs.writeFile(contextFile, '', 'utf-8');
          console.log('Initialized .byterover/context.jsonl');
        }

        // Create .gitignore if not exists
        const gitignore = join(dir, '.gitignore');
        try {
          await fs.access(gitignore);
        } catch {
          await fs.writeFile(gitignore, '# Ignore embeddings cache\n*.cache\n', 'utf-8');
        }

        console.log('ByteRover initialized successfully!');
        console.log(`\nTo use with Claude Code:\n  claude mcp add byterover -- npx context-capture serve`);
      } catch (error) {
        console.error('Failed to initialize:', error);
        process.exit(1);
      }
    });

  // Serve command (MCP server)
  program
    .command('serve')
    .description('Start MCP server for coding assistants (stdio transport)')
    .action(async () => {
      try {
        await startMcpServer();
      } catch (error) {
        console.error('Failed to start server:', error);
        process.exit(1);
      }
    });

  // Add command
  program
    .command('add')
    .description('Add knowledge to the context tree')
    .argument('<content>', 'Content to store (or use - for stdin)')
    .action(async (content: string) => {
      try {
        let textToStore = content;

        // Read from stdin if '-'
        if (content === '-') {
          const chunks: Buffer[] = [];
          for await (const chunk of process.stdin) {
            chunks.push(chunk);
          }
          textToStore = Buffer.concat(chunks).toString('utf-8');
        }

        const agent = new ContextCaptureAgent();
        await agent.initialize();

        console.log('Extracting knowledge...');
        const result = await agent.storeKnowledge(textToStore);

        console.log(`\nStored ${result.entitiesAdded} entities, ${result.relationsAdded} relations`);
        if (result.entities.length > 0) {
          console.log('\nEntities:');
          result.entities.forEach(e => console.log(`  - ${e}`));
        }
      } catch (error) {
        console.error('Failed to add knowledge:', error);
        process.exit(1);
      }
    });

  // Search command
  program
    .command('search')
    .description('Search the context tree')
    .argument('<query>', 'Search query')
    .option('-l, --limit <number>', 'Max results', '5')
    .action(async (query: string, options: { limit: string }) => {
      try {
        const agent = new ContextCaptureAgent();
        await agent.initialize();

        const result = await agent.retrieveKnowledge(query, parseInt(options.limit));

        console.log(`Search: "${query}" (${result.method} search)\n`);

        if (result.results.length === 0) {
          console.log('No results found');
          return;
        }

        result.results.forEach((r, i) => {
          console.log(`${i + 1}. ${r.entity.name} [${r.entity.type}] (score: ${r.score.toFixed(2)})`);
          r.matchedObservations.slice(0, 3).forEach(obs => {
            console.log(`   - ${obs}`);
          });
          console.log('');
        });
      } catch (error) {
        console.error('Search failed:', error);
        process.exit(1);
      }
    });

  // Tree command
  program
    .command('tree')
    .description('Display the context tree')
    .option('-s, --stats', 'Show statistics only')
    .action(async (options: { stats?: boolean }) => {
      try {
        const agent = new ContextCaptureAgent();
        await agent.initialize();

        if (options.stats) {
          const stats = await agent.getStats();
          console.log('Context Tree Statistics:');
          console.log(`  Entities: ${stats.entityCount}`);
          console.log(`  Relations: ${stats.relationCount}`);
          console.log('\nEntity Types:');
          Object.entries(stats.entityTypes).forEach(([type, count]) => {
            console.log(`  ${type}: ${count}`);
          });
          return;
        }

        const tree = await agent.getTree();

        if (tree.entities.length === 0) {
          console.log('Context tree is empty. Use "context-capture add" to add knowledge.');
          return;
        }

        console.log('Context Tree:\n');

        // Group by type
        const byType: Record<string, typeof tree.entities> = {};
        for (const entity of tree.entities) {
          if (!byType[entity.type]) byType[entity.type] = [];
          byType[entity.type].push(entity);
        }

        for (const [type, entities] of Object.entries(byType)) {
          console.log(`[${type.toUpperCase()}]`);
          for (const entity of entities) {
            console.log(`  ${entity.name}`);
            entity.observations.slice(0, 2).forEach(obs => {
              console.log(`    - ${obs}`);
            });
          }
          console.log('');
        }

        if (tree.relations.length > 0) {
          console.log('[RELATIONS]');
          tree.relations.forEach(r => {
            console.log(`  ${r.source} --${r.relationType}--> ${r.target}`);
          });
        }
      } catch (error) {
        console.error('Failed to display tree:', error);
        process.exit(1);
      }
    });

  // Clear command
  program
    .command('clear')
    .description('Clear all stored knowledge')
    .option('-f, --force', 'Skip confirmation')
    .action(async (options: { force?: boolean }) => {
      try {
        if (!options.force) {
          console.log('This will delete all stored knowledge. Use --force to confirm.');
          return;
        }

        const agent = new ContextCaptureAgent();
        await agent.initialize();
        await agent.clear();

        console.log('Context tree cleared');
      } catch (error) {
        console.error('Failed to clear:', error);
        process.exit(1);
      }
    });

  return program;
}
