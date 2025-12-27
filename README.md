# Context Capture Agent

A TypeScript CLI and MCP server for capturing, storing, and retrieving programming knowledge. Integrates with Claude Code and Cursor via Model Context Protocol (MCP).

## Features

- **Context Tree Storage**: Stores entities (functions, classes, patterns, decisions) and their relations in JSONL format
- **LLM-based Entity Extraction**: Uses Gemini 2.5 Flash for intelligent entity and relationship extraction
- **Semantic Search**: Uses Gemini embeddings for similarity-based retrieval
- **MCP Integration**: Works as an MCP server with Claude Code and Cursor
- **CLI Interface**: Direct terminal access for managing knowledge

## Installation

```bash
npm install
npm run build
```

## Setup

### 1. Initialize in your project

```bash
npx context-capture init
```

This creates `.byterover/context.jsonl` in your project.

### 2. Set API Key (optional but recommended)

```bash
export GOOGLE_API_KEY=your-api-key
```

Without API key: Uses regex-based extraction and keyword search
With API key: Uses Gemini for intelligent extraction and semantic search

### 3. Connect to Claude Code

```bash
claude mcp add byterover -- npx context-capture serve
```

### 4. Connect to Cursor

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "byterover": {
      "type": "stdio",
      "command": "npx",
      "args": ["context-capture", "serve"]
    }
  }
}
```

## CLI Commands

| Command | Description |
|---------|-------------|
| `context-capture init` | Initialize .byterover/ directory |
| `context-capture serve` | Start MCP server (stdio mode) |
| `context-capture add <content>` | Add knowledge manually |
| `context-capture search <query>` | Search context tree |
| `context-capture tree` | Display context tree |
| `context-capture tree --stats` | Show statistics |
| `context-capture clear --force` | Clear all knowledge |

## MCP Tools
### Similar to OG byterover MCP tool which I have used in many of my personel projects😊.

### byterover-store-knowledge

Store knowledge by extracting programming facts from content.

```json
{
  "messages": "The AuthService class handles JWT token validation using jsonwebtoken library"
}
```

### byterover-retrieve-knowledge

Retrieve relevant knowledge for a query.

```json
{
  "query": "authentication",
  "limit": 3
}
```

## Architecture

```
┌─────────────────────────────────────────┐
│           CLI (Commander.js)            │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│        MCP Server (stdio transport)     │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│       Context Capture Agent             │
│  - Entity extraction (Gemini 2.5 Flash) │
│  - Embeddings (gemini-embedding-001)    │
└─────────────────┬───────────────────────┘
                  │
┌─────────────────▼───────────────────────┐
│       Context Tree (JSONL Storage)      │
│  - Entities: name, type, observations[] │
│  - Relations: source → target           │
└─────────────────────────────────────────┘
```

## Context Tree Structure

### Entity Types
- `function` - Functions and methods
- `class` - Classes and constructors
- `file` - File references
- `concept` - Abstract concepts
- `pattern` - Design patterns
- `decision` - Architectural decisions
- `variable` - Important variables/constants
- `module` - Modules and packages
- `api` - API endpoints
- `config` - Configuration settings

### Example Storage (JSONL)

```jsonl
{"type":"entity","data":{"name":"AuthService","type":"class","observations":["Handles JWT validation","Uses jsonwebtoken library"],"createdAt":"2024-01-01T00:00:00Z","updatedAt":"2024-01-01T00:00:00Z"}}
{"type":"relation","data":{"source":"AuthService","target":"jsonwebtoken","relationType":"uses","createdAt":"2024-01-01T00:00:00Z"}}
```

## Development

```bash
# Run in dev mode
npm run dev

# Build
npm run build

# Start MCP server
npm run serve
```

## Testing

### Run Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run unit tests only
npm run test:unit

# Run integration tests only
npm run test:integration

# Run tests with coverage
npm run test:coverage
```

### Test Structure

```
tests/
├── unit/                           # Unit tests
│   ├── entity-extractor.test.ts    # FallbackExtractor tests (8 tests)
│   ├── persistence.test.ts         # Persistence class tests (11 tests)
│   └── context-tree.test.ts        # ContextTreeManager tests (22 tests)
└── integration/                    # Integration tests
    ├── context-agent.spec.ts       # ContextCaptureAgent tests (13 tests)
    └── mcp-tools.spec.ts           # MCP tool workflow tests (9 tests)
```

### Test Coverage

| Module | Tests | Coverage |
|--------|-------|----------|
| FallbackExtractor | 8 | Function extraction, class detection, imports, file paths |
| Persistence | 11 | JSONL read/write, entity merging, relations, caching |
| ContextTreeManager | 22 | Entity/relation CRUD, keyword search, similarity search |
| ContextCaptureAgent | 13 | Knowledge store/retrieve, stats, tree operations |
| MCP Tools | 9 | End-to-end store/retrieve workflows |

**Total: 63 tests**

### Quick Test Commands

```bash
# Navigate to project
cd context-capture-agent

# See all available commands
npm run dev -- --help

# Initialize .byterover/ directory
npm run dev -- init

# Add knowledge (text content)
npm run dev -- add "The UserController class handles HTTP requests. It uses AuthService for authentication."

# Add knowledge from stdin (for longer content)
echo "Your content here" | npm run dev -- add -

# Search for knowledge
npm run dev -- search "authentication"

# Search with custom limit
npm run dev -- search "controller" --limit 10

# View full context tree
npm run dev -- tree

# View statistics only
npm run dev -- tree --stats

# Clear all stored knowledge
npm run dev -- clear --force
```

### Test MCP Server

```bash
# Start MCP server (waits for stdio input from coding assistants)
npm run dev -- serve
```

The server logs status to stderr. Connect via Claude Code or Cursor to use the MCP tools.

### Environment Variables

Create a `.env` file for API key:

```
GOOGLE_API_KEY=your-gemini-api-key
```

- **With API key**: LLM-based extraction + semantic search (embeddings)
- **Without API key**: Regex-based extraction + keyword search (still functional)

## Tech Stack

- TypeScript 5.x
- @modelcontextprotocol/sdk (MCP)
- @google/genai (Gemini 2.5 Flash)
- Commander.js (CLI)
- Zod (validation)
- Vitest (testing)

