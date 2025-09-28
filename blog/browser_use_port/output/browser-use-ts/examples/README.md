# Browser-Use TypeScript Examples

This directory contains comprehensive examples demonstrating how to use the browser-use TypeScript library for various web automation tasks.

## Prerequisites

Before running any examples, make sure you have:

1. **Node.js 18+** installed
2. **Required environment variables** set up:
   ```bash
   # Copy the example environment file
   cp .env.example .env
   
   # Edit .env and add your API keys
   OPENAI_API_KEY=your_openai_api_key_here
   # Add other API keys as needed
   ```
3. **Dependencies installed**:
   ```bash
   npm install
   ```

## Examples Overview

### 1. Basic Example (`basic-example.ts`)
**Perfect for beginners** - Shows the simplest way to create and run a browser automation agent.

- **Task**: Search for laptops on Amazon and get the price of the best-rated option
- **Features**: Basic agent setup, simple task execution
- **Run**: `npm run example:basic`

```typescript
import { Agent } from 'browser-use-ts';
import { ChatOpenAI } from '@langchain/openai';

const llm = new ChatOpenAI({ modelName: 'gpt-4o' });
const agent = new Agent('Search Amazon for laptops', llm);
await agent.run();
```

### 2. Travel Booking Example (`travel-booking-example.ts`)
**Intermediate** - Demonstrates handling complex travel booking sites with anti-automation measures.

- **Task**: Find flights on Kayak with specific dates and routes
- **Features**: Custom browser config, visible browser mode, error handling
- **Run**: `npm run example:travel`

Key features:
- Non-headless mode for CAPTCHA handling
- Custom user agent and viewport
- Longer retry delays for travel sites
- Conversation saving

### 3. Memory Example (`memory-example.ts`)
**Advanced** - Shows how to use memory for complex, multi-step tasks.

- **Task**: Crawl documentation pages and create summaries
- **Features**: Memory configuration, structured output, batch processing
- **Run**: `npm run example:memory`

Key features:
- Memory-enhanced agent for context retention
- Structured JSON output
- Batch URL processing
- Memory statistics tracking

### 4. Advanced Example (`advanced-example.ts`)
**Expert level** - Comprehensive example with custom functions and multiple LLMs.

- **Task**: Research AI browser automation tools across GitHub and Reddit
- **Features**: Custom actions, multiple LLMs, hooks, validation
- **Run**: `npm run example:advanced`

Key features:
- Custom action registry (`take_notes`, `highlight_important`)
- Multiple LLM models for different tasks
- Step hooks and callbacks
- Output validation
- GIF generation
- Comprehensive error handling

## Running Examples

### Quick Start
```bash
# Run basic example
npm run example:basic

# Run travel booking example  
npm run example:travel

# Run memory example
npm run example:memory

# Run advanced example
npm run example:advanced
```

### Manual Execution
```bash
# Using tsx (recommended for development)
npx tsx examples/basic-example.ts

# Using Node.js (requires compilation)
npm run build
node dist/examples/basic-example.js
```

## Example Configuration

### Environment Variables
Create a `.env` file with your API keys:
```bash
# Required for all examples
OPENAI_API_KEY=sk-...

# Optional: Disable telemetry
ANONYMIZED_TELEMETRY=false

# Optional: Enable debug logging
BROWSER_USE_LOGGING_LEVEL=debug
```

### Browser Configuration
Most examples include browser configuration options:

```typescript
const browserConfig: BrowserConfig = {
  headless: false,          // Show browser window
  disableSecurity: false,   // Keep security features
  newContextConfig: {
    viewport: { width: 1280, height: 720 },
    waitBetweenActions: 2000,
    userAgent: 'Mozilla/5.0...',
  }
};
```

## Common Patterns

### Error Handling
```typescript
try {
  const history = await agent.run(maxSteps);
  if (history.isSuccessful()) {
    console.log('✅ Success:', history.finalResult());
  } else {
    console.log('❌ Failed:', history.errors());
  }
} catch (error) {
  console.error('Agent error:', error);
} finally {
  await agent.close();
}
```

### Step Monitoring
```typescript
async function onStepStart(agent: Agent) {
  console.log('Starting new step...');
}

async function onStepEnd(agent: Agent) {
  console.log('Step completed');
}

await agent.run(maxSteps, onStepStart, onStepEnd);
```

### Custom Actions
```typescript
// Register custom action
registry.registerAction(
  'custom_action',
  'Description of what this action does',
  { param: 'string' },
  async (params) => {
    // Your custom logic here
    return { isDone: false, extractedContent: 'result' };
  }
);
```

### Memory Configuration
```typescript
const memoryConfig: MemoryConfig = {
  agentId: 'my-agent',
  memoryInterval: 5,
  embedderProvider: 'openai',
  embedderModel: 'text-embedding-3-small',
};

const agent = new Agent(task, llm, {
  enableMemory: true,
  memoryConfig,
});
```

## Troubleshooting

### Common Issues

1. **"API key not found"**
   - Ensure your `.env` file is properly configured
   - Check that environment variables are loaded: `dotenv.config()`

2. **Browser doesn't open**
   - Set `headless: false` in browser config
   - Check if you have sufficient permissions

3. **Agent gets stuck**
   - Reduce `maxSteps` or increase `maxFailures`
   - Add more specific `includeAttributes` for better element detection
   - Enable `saveConversationPath` to debug the conversation

4. **Memory errors**
   - Ensure you have sufficient disk space
   - Check memory configuration parameters
   - Verify embedding model credentials

### Debug Mode
Enable detailed logging:
```bash
export BROWSER_USE_LOGGING_LEVEL=debug
npm run example:basic
```

### Save Execution Data
Most examples save execution data for debugging:
- `*-conversation.txt` - Full conversation history
- `*-history.json` - Structured execution history  
- `browsing-notes.json` - Custom notes (advanced example)
- `*.gif` - Visual session recording (when enabled)

## Next Steps

1. **Explore the source code** in `/src` to understand the library structure
2. **Modify examples** to suit your specific use cases
3. **Create custom actions** for your domain-specific needs
4. **Experiment with different LLM models** and configurations
5. **Build production applications** using the patterns shown

## Contributing

Found an issue or want to add an example? Please:
1. Check existing issues and examples
2. Follow the established code style
3. Add proper documentation and comments
4. Test your example thoroughly
5. Submit a pull request

For more information, visit the [Browser-Use Documentation](https://docs.browser-use.com).