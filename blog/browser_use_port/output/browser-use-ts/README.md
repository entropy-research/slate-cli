# Browser-Use TypeScript

[![npm version](https://badge.fury.io/js/browser-use-ts.svg)](https://badge.fury.io/js/browser-use-ts)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3+-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Tests](https://github.com/browser-use/browser-use-ts/workflows/Tests/badge.svg)](https://github.com/browser-use/browser-use-ts/actions)

A powerful TypeScript library for creating AI agents that can interact with web browsers. This is a complete TypeScript port of the popular [browser-use](https://github.com/browser-use/browser-use) Python library, providing the same functionality with full TypeScript support and modern JavaScript tooling.

## Features

- 🤖 **AI-Powered Browser Automation** - Create agents that can navigate, click, type, and extract information from web pages
- 🎯 **Multi-LLM Support** - Works with OpenAI, Anthropic, Google, and other LLM providers via LangChain
- 🧠 **Memory System** - Agents can remember context across sessions for complex multi-step tasks
- 🔧 **Custom Actions** - Extend functionality with your own custom browser actions
- 🎭 **Multiple Browser Support** - Playwright-based with support for Chromium, Firefox, and WebKit
- 📊 **Built-in Telemetry** - Optional usage analytics and performance monitoring
- 🛡️ **Type Safety** - Full TypeScript support with comprehensive type definitions
- 🧪 **Well Tested** - Comprehensive test suite with high coverage

## Quick Start

### Installation

```bash
npm install browser-use-ts @langchain/openai playwright
```

### Basic Usage

```typescript
import { Agent } from 'browser-use-ts';
import { ChatOpenAI } from '@langchain/openai';

// Initialize the LLM
const llm = new ChatOpenAI({
  modelName: 'gpt-4o',
  temperature: 0.0,
});

// Create an agent
const agent = new Agent(
  'Go to amazon.com and search for wireless headphones',
  llm
);

// Run the agent
async function main() {
  const history = await agent.run();
  
  if (history.isSuccessful()) {
    console.log('Task completed successfully!');
    console.log('Result:', history.finalResult());
  }
  
  await agent.close();
}

main().catch(console.error);
```

## Examples

### Travel Booking

```typescript
import { Agent, BrowserConfig } from 'browser-use-ts';
import { ChatOpenAI } from '@langchain/openai';

const llm = new ChatOpenAI({ modelName: 'gpt-4o' });

// Configure browser for travel sites (non-headless for CAPTCHAs)
const browserConfig: BrowserConfig = {
  headless: false,
  newContextConfig: {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    viewport: { width: 1280, height: 720 },
  }
};

const agent = new Agent(
  'Find the cheapest flight from NYC to London on 2024-06-15',
  llm,
  { browserConfig }
);

const history = await agent.run(30); // Allow more steps for complex booking sites
```

### Memory-Enhanced Research

```typescript
import { Agent, MemoryConfig } from 'browser-use-ts';
import { ChatOpenAI } from '@langchain/openai';

const llm = new ChatOpenAI({ modelName: 'gpt-4o-mini' });

const memoryConfig: MemoryConfig = {
  agentId: 'research-agent',
  memoryInterval: 5,
  embedderProvider: 'openai',
  embedderModel: 'text-embedding-3-small',
};

const agent = new Agent(
  'Research the latest developments in AI and create a summary',
  llm,
  {
    enableMemory: true,
    memoryConfig,
    maxActionsPerStep: 3,
  }
);

const history = await agent.run(50);
```

### Custom Actions

```typescript
import { Agent, Registry } from 'browser-use-ts';

// Create custom registry with additional actions
class CustomRegistry extends Registry {
  constructor() {
    super();
    
    this.registerAction(
      'take_screenshot',
      'Take a screenshot of the current page',
      { filename: 'string' },
      async (params) => {
        // Custom screenshot logic
        console.log(`Taking screenshot: ${params.filename}`);
        return {
          isDone: false,
          extractedContent: `Screenshot saved as ${params.filename}`,
          includeInMemory: true
        };
      }
    );
  }
}

const customRegistry = new CustomRegistry();
const controller = new Controller(customRegistry);

const agent = new Agent(
  'Navigate to example.com and take a screenshot',
  llm,
  { controller }
);
```

## Advanced Configuration

### Browser Settings

```typescript
import { Browser, BrowserConfig } from 'browser-use-ts';

const browserConfig: BrowserConfig = {
  headless: true,                    // Run in headless mode
  disableSecurity: false,            // Keep security features enabled
  proxy: {                          // Configure proxy
    server: 'http://proxy.example.com:8080',
    username: 'user',
    password: 'pass'
  },
  extraBrowserArgs: [               // Additional Chrome arguments
    '--no-sandbox',
    '--disable-dev-shm-usage'
  ],
  newContextConfig: {
    viewport: { width: 1920, height: 1080 },
    userAgent: 'Custom User Agent',
    waitBetweenActions: 1000,       // Wait 1s between actions
  }
};

const browser = new Browser(browserConfig);
const agent = new Agent(task, llm, { browser });
```

### Agent Settings

```typescript
const agent = new Agent(task, llm, {
  // Vision settings
  useVision: true,                   // Enable screenshot analysis
  useVisionForPlanner: false,        // Disable vision for planner
  
  // Error handling
  maxFailures: 3,                    // Max consecutive failures
  retryDelay: 10,                    // Delay between retries (seconds)
  
  // Action settings
  maxActionsPerStep: 5,              // Max actions per step
  includeAttributes: [               // HTML attributes to include
    'title', 'aria-label', 'placeholder'
  ],
  
  // LLM settings
  pageExtractionLlm: extractionLlm,  // Separate LLM for extraction
  plannerLlm: plannerLlm,           // Separate LLM for planning
  plannerInterval: 3,               // Run planner every 3 steps
  
  // Debugging
  saveConversationPath: './conversation.txt',
  generateGif: './session.gif',     // Generate GIF of session
  validateOutput: true,             // Validate final output
});
```

## API Reference

### Core Classes

#### `Agent`

The main class for creating and running browser automation agents.

```typescript
class Agent<Context = any> {
  constructor(
    task: string,
    llm: BaseChatModel,
    options?: AgentConstructorOptions<Context>
  );
  
  async run(maxSteps?: number): Promise<AgentHistoryList>;
  async step(stepInfo?: AgentStepInfo): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
  async close(): Promise<void>;
}
```

#### `Browser`

Manages browser instances and configuration.

```typescript
class Browser {
  constructor(config?: BrowserConfig);
  
  async newContext(config?: BrowserContextConfig): Promise<BrowserContext>;
  async getPlaywrightBrowser(): Promise<PlaywrightBrowser>;
  async close(): Promise<void>;
}
```

#### `Controller`

Manages action execution and registry.

```typescript
class Controller<Context = any> {
  constructor(registry?: Registry);
  
  async act(
    action: ActionModel,
    browserContext: BrowserContext,
    llm?: BaseChatModel,
    sensitiveData?: Record<string, string>,
    filePaths?: string[],
    context?: Context
  ): Promise<ActionResult>;
}
```

### Configuration Interfaces

#### `AgentConstructorOptions`

```typescript
interface AgentConstructorOptions<Context = any> {
  browser?: Browser;
  browserContext?: BrowserContext;
  controller?: Controller<Context>;
  useVision?: boolean;
  enableMemory?: boolean;
  memoryConfig?: MemoryConfig;
  maxFailures?: number;
  retryDelay?: number;
  maxActionsPerStep?: number;
  // ... more options
}
```

#### `BrowserConfig`

```typescript
interface BrowserConfig {
  headless?: boolean;
  disableSecurity?: boolean;
  cdpUrl?: string;
  wssUrl?: string;
  browserBinaryPath?: string;
  proxy?: ProxySettings;
  extraBrowserArgs?: string[];
  newContextConfig?: BrowserContextConfig;
}
```

#### `MemoryConfig`

```typescript
interface MemoryConfig {
  agentId: string;
  memoryInterval: number;
  embedderProvider: string;
  embedderModel: string;
  embedderDims?: number;
  llmInstance?: BaseChatModel;
}
```

## Testing

The library includes a comprehensive test suite:

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test
npm test browser.test.ts

# Run tests in watch mode
npm run test:watch
```

## Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

### Development Setup

```bash
# Clone the repository
git clone https://github.com/browser-use/browser-use-ts.git
cd browser-use-ts

# Install dependencies
npm install

# Run tests
npm test

# Build the library
npm run build

# Run examples
npm run example:basic
```

### Project Structure

```
src/
├── agent/           # Core agent functionality
├── browser/         # Browser management
├── controller/      # Action execution
├── dom/            # DOM processing
├── telemetry/      # Analytics and monitoring
├── utils/          # Utility functions
└── index.ts        # Main exports

examples/           # Usage examples
tests/             # Test suite
docs/              # Documentation
```

## Environment Variables

```bash
# Required for LLM functionality
OPENAI_API_KEY=your_openai_key_here
ANTHROPIC_API_KEY=your_anthropic_key_here

# Optional settings
ANONYMIZED_TELEMETRY=true          # Enable/disable telemetry
BROWSER_USE_LOGGING_LEVEL=info     # Logging level
```

## Troubleshooting

### Common Issues

**"Browser fails to launch"**
```typescript
// Try disabling security features for development
const browser = new Browser({ disableSecurity: true });
```

**"Agent gets stuck on a page"**
```typescript
// Increase max failures and add more specific attributes
const agent = new Agent(task, llm, {
  maxFailures: 5,
  includeAttributes: ['data-testid', 'class', 'id']
});
```

**"Out of memory errors"**
```typescript
// Use a smaller model for extraction
const agent = new Agent(task, llm, {
  pageExtractionLlm: new ChatOpenAI({ modelName: 'gpt-4o-mini' })
});
```

### Debug Mode

Enable detailed logging:

```bash
BROWSER_USE_LOGGING_LEVEL=debug npm run example:basic
```

## Comparison with Python Version

| Feature | Python | TypeScript |
|---------|--------|------------|
| Core Agent | ✅ | ✅ |
| Memory System | ✅ | ✅ |
| Custom Actions | ✅ | ✅ |
| Multi-LLM Support | ✅ | ✅ |
| Telemetry | ✅ | ✅ |
| Type Safety | ❌ | ✅ |
| Package Management | pip | npm |
| Runtime | Python 3.8+ | Node.js 18+ |

## Roadmap

- [ ] Additional LLM provider support
- [ ] Enhanced mobile browser support
- [ ] Visual testing capabilities
- [ ] Cloud deployment helpers
- [ ] Performance optimizations
- [ ] Advanced debugging tools

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Acknowledgments

- Original [browser-use](https://github.com/browser-use/browser-use) Python library
- [Playwright](https://playwright.dev/) for browser automation
- [LangChain](https://js.langchain.com/) for LLM integration
- [Vitest](https://vitest.dev/) for testing framework

## Support

- 📖 [Documentation](https://docs.browser-use.com)
- 🐛 [Issue Tracker](https://github.com/browser-use/browser-use-ts/issues)
- 💬 [Discussions](https://github.com/browser-use/browser-use-ts/discussions)
- 📧 [Email Support](mailto:support@browser-use.com)

---

**Made with ❤️ by the Browser-Use community**