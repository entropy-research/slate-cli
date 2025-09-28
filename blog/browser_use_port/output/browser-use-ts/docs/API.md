# Browser-Use TypeScript API Reference

This document provides comprehensive API documentation for browser-use-ts.

## Table of Contents

- [Core Classes](#core-classes)
- [Configuration Interfaces](#configuration-interfaces)
- [Action System](#action-system)
- [Memory System](#memory-system)
- [Utility Functions](#utility-functions)
- [Error Handling](#error-handling)

## Core Classes

### Agent

The main class for creating and controlling browser automation agents.

```typescript
class Agent<Context = any> {
  constructor(
    task: string,
    llm: BaseChatModel,
    options?: AgentConstructorOptions<Context>
  );
}
```

#### Constructor Parameters

- **`task`** (`string`) - Description of what the agent should accomplish
- **`llm`** (`BaseChatModel`) - Language model for decision making and action planning
- **`options`** (`AgentConstructorOptions<Context>`) - Optional configuration settings

#### Properties

```typescript
readonly task: string;                    // The agent's task description
readonly llm: BaseChatModel;             // The language model instance
readonly state: AgentState;              // Current agent state
readonly settings: AgentSettings;        // Agent configuration
readonly browser: Browser;               // Browser instance
readonly browserContext: BrowserContext; // Browser context
readonly controller: Controller<Context>; // Action controller
```

#### Methods

##### `run(maxSteps?, onStepStart?, onStepEnd?): Promise<AgentHistoryList>`

Executes the agent's task.

```typescript
async run(
  maxSteps: number = 100,
  onStepStart?: AgentHookFunc<Context>,
  onStepEnd?: AgentHookFunc<Context>
): Promise<AgentHistoryList>
```

**Parameters:**
- `maxSteps` - Maximum number of steps to execute (default: 100)
- `onStepStart` - Optional hook called before each step
- `onStepEnd` - Optional hook called after each step

**Returns:** Agent execution history with results

**Example:**
```typescript
const history = await agent.run(20, 
  async (agent) => console.log(`Starting step ${agent.state.nSteps}`),
  async (agent) => console.log(`Completed step ${agent.state.nSteps}`)
);
```

##### `step(stepInfo?): Promise<void>`

Executes a single step of the agent's task.

```typescript
async step(stepInfo?: AgentStepInfo): Promise<void>
```

##### `pause(): void`

Pauses the agent execution.

```typescript
pause(): void
```

##### `resume(): void`

Resumes paused agent execution.

```typescript
resume(): void
```

##### `stop(): void`

Stops the agent execution permanently.

```typescript
stop(): void
```

##### `saveHistory(filePath?): void`

Saves execution history to a file.

```typescript
saveHistory(filePath?: string): void
```

##### `close(): Promise<void>`

Closes the agent and cleans up resources.

```typescript
async close(): Promise<void>
```

### Browser

Manages browser instances and configuration.

```typescript
class Browser {
  constructor(config?: BrowserConfig);
}
```

#### Methods

##### `newContext(config?): Promise<BrowserContext>`

Creates a new browser context.

```typescript
async newContext(config?: BrowserContextConfig): Promise<BrowserContext>
```

##### `getPlaywrightBrowser(): Promise<PlaywrightBrowser>`

Gets the underlying Playwright browser instance.

```typescript
async getPlaywrightBrowser(): Promise<PlaywrightBrowser>
```

##### `close(): Promise<void>`

Closes the browser and all contexts.

```typescript
async close(): Promise<void>
```

### BrowserContext

Represents a browser context (similar to an incognito window).

```typescript
class BrowserContext {
  constructor(browser: Browser, config?: BrowserContextConfig);
}
```

#### Methods

##### `getState(): Promise<BrowserState>`

Gets the current state of the browser context.

```typescript
async getState(): Promise<BrowserState>
```

##### `getCurrentPage(): Promise<Page>`

Gets the currently active page.

```typescript
async getCurrentPage(): Promise<Page>
```

##### `close(): Promise<void>`

Closes the browser context.

```typescript
async close(): Promise<void>
```

### Controller

Manages action execution and registry.

```typescript
class Controller<Context = any> {
  constructor(registry?: Registry);
}
```

#### Methods

##### `act(action, browserContext, llm?, sensitiveData?, filePaths?, context?): Promise<ActionResult>`

Executes an action in the browser context.

```typescript
async act(
  action: ActionModel,
  browserContext: BrowserContext,
  llm?: BaseChatModel,
  sensitiveData?: Record<string, string>,
  filePaths?: string[],
  context?: Context
): Promise<ActionResult>
```

### Registry

Manages available actions and their implementations.

```typescript
class Registry {
  constructor();
}
```

#### Methods

##### `registerAction(name, description, paramSchema, implementation): void`

Registers a new action.

```typescript
registerAction(
  name: string,
  description: string,
  paramSchema: z.ZodSchema,
  implementation: ActionFunction
): void
```

**Example:**
```typescript
registry.registerAction(
  'custom_click',
  'Performs a custom click action',
  z.object({ elementIndex: z.number() }),
  async (params) => {
    // Implementation
    return { isDone: false, extractedContent: 'Clicked element' };
  }
);
```

##### `getPromptDescription(page?): string`

Gets prompt description of available actions.

```typescript
getPromptDescription(page?: any): string
```

##### `createActionModel(includeActions?, page?): any`

Creates a dynamic action model.

```typescript
createActionModel(includeActions?: string[], page?: any): any
```

## Configuration Interfaces

### AgentConstructorOptions

Configuration options for Agent constructor.

```typescript
interface AgentConstructorOptions<Context = any> {
  // Browser configuration
  browser?: Browser;
  browserContext?: BrowserContext;
  controller?: Controller<Context>;
  
  // Initial setup
  sensitiveData?: Record<string, string>;
  initialActions?: Array<Record<string, Record<string, any>>>;
  
  // Callbacks
  registerNewStepCallback?: StepCallback<Context>;
  registerDoneCallback?: DoneCallback;
  registerExternalAgentStatusRaiseErrorCallback?: StatusCallback;
  
  // Agent settings
  useVision?: boolean;                    // Enable vision capabilities (default: true)
  useVisionForPlanner?: boolean;         // Enable vision for planner (default: false)
  saveConversationPath?: string;         // Path to save conversation
  saveConversationPathEncoding?: string; // Encoding for conversation file
  maxFailures?: number;                  // Max consecutive failures (default: 3)
  retryDelay?: number;                   // Delay between retries in seconds (default: 10)
  overrideSystemMessage?: string;        // Custom system message
  extendSystemMessage?: string;          // Additional system message content
  maxInputTokens?: number;               // Max input tokens (default: 128000)
  validateOutput?: boolean;              // Validate final output (default: false)
  messageContext?: string;               // Additional message context
  generateGif?: boolean | string;        // Generate session GIF
  availableFilePaths?: string[];         // Available file paths for actions
  includeAttributes?: string[];          // HTML attributes to include
  maxActionsPerStep?: number;            // Max actions per step (default: 10)
  toolCallingMethod?: ToolCallingMethod; // Tool calling method
  pageExtractionLlm?: BaseChatModel;     // LLM for page extraction
  plannerLlm?: BaseChatModel;           // LLM for planning
  plannerInterval?: number;              // Planner interval in steps (default: 1)
  isPlannerReasoning?: boolean;          // Enable planner reasoning
  extendPlannerSystemMessage?: string;   // Additional planner system message
  injectedAgentState?: AgentState;       // Pre-configured agent state
  context?: Context;                     // Custom context object
  savePlaywrightScriptPath?: string;     // Path to save Playwright script
  enableMemory?: boolean;                // Enable memory system (default: true)
  memoryConfig?: MemoryConfig;          // Memory configuration
  source?: string;                       // Source identifier
}
```

### BrowserConfig

Configuration for browser instances.

```typescript
interface BrowserConfig {
  headless?: boolean;                    // Run in headless mode (default: true)
  disableSecurity?: boolean;            // Disable browser security features
  cdpUrl?: string;                      // Chrome DevTools Protocol URL
  wssUrl?: string;                      // WebSocket URL for remote browser
  browserBinaryPath?: string;           // Path to browser binary
  chromeRemoteDebuggingPort?: number;   // Chrome remote debugging port
  proxy?: ProxySettings;                // Proxy configuration
  extraBrowserArgs?: string[];          // Additional browser arguments
  newContextConfig?: BrowserContextConfig; // Default context configuration
}
```

### BrowserContextConfig

Configuration for browser contexts.

```typescript
interface BrowserContextConfig {
  viewport?: { width: number; height: number }; // Viewport size
  userAgent?: string;                           // Custom user agent
  waitBetweenActions?: number;                 // Wait time between actions (ms)
  browserWindowSize?: { width: number; height: number }; // Browser window size
  recordVideo?: boolean;                       // Record session video
  recordVideoPath?: string;                   // Video recording path
  locale?: string;                            // Browser locale
  timezone?: string;                          // Browser timezone
  permissions?: string[];                     // Browser permissions
  geolocation?: { latitude: number; longitude: number }; // Geolocation
  colorScheme?: 'light' | 'dark' | 'no-preference'; // Color scheme preference
}
```

### MemoryConfig

Configuration for the memory system.

```typescript
interface MemoryConfig {
  agentId: string;                     // Unique agent identifier
  memoryInterval: number;              // Create memory every N steps
  embedderProvider: string;            // Embedding provider ('openai', etc.)
  embedderModel: string;               // Embedding model name
  embedderDims?: number;               // Embedding dimensions
  llmInstance?: BaseChatModel;         // LLM instance for memory processing
  maxMemoryItems?: number;             // Maximum memory items to retain
  memoryDecayFactor?: number;          // Memory decay factor over time
}
```

### ProxySettings

Proxy configuration.

```typescript
interface ProxySettings {
  server: string;                      // Proxy server URL
  username?: string;                   // Proxy username
  password?: string;                   // Proxy password
  bypass?: string;                     // Bypass patterns
}
```

## Action System

### ActionResult

Result of executing an action.

```typescript
interface ActionResult {
  isDone: boolean;                     // Whether the task is complete
  extractedContent?: string;           // Content extracted from the action
  error?: string;                      // Error message if action failed
  includeInMemory: boolean;           // Whether to include in memory
  screenshot?: string;                 // Base64 screenshot
  metadata?: Record<string, any>;      // Additional metadata
}
```

### ActionModel

Dynamic model representing available actions.

```typescript
// Example action models
interface ClickAction {
  click_element: { index: number };
}

interface InputAction {
  input_text: { text: string; index: number };
}

interface NavigateAction {
  go_to_url: { url: string };
}

interface DoneAction {
  done: { success: boolean; text: string };
}
```

### Built-in Actions

#### Navigation Actions

- `go_to_url` - Navigate to a URL
- `go_back` - Go back in browser history
- `go_forward` - Go forward in browser history
- `refresh_page` - Refresh current page

#### Interaction Actions

- `click_element` - Click an element by index
- `input_text` - Input text into an element
- `select_option` - Select option from dropdown
- `upload_file` - Upload file to file input

#### Information Actions

- `extract_content` - Extract page content
- `take_screenshot` - Take page screenshot
- `get_page_title` - Get page title
- `get_current_url` - Get current URL

#### Tab Management

- `open_tab` - Open new tab
- `close_tab` - Close current tab
- `switch_tab` - Switch to tab by index

#### Utility Actions

- `scroll_down` - Scroll page down
- `scroll_up` - Scroll page up
- `wait` - Wait for specified time
- `done` - Mark task as complete

## Memory System

### Memory

Manages agent memory and context retention.

```typescript
class Memory {
  constructor(
    messageManager: MessageManager,
    llm: BaseChatModel,
    config?: MemoryConfig
  );
}
```

#### Methods

##### `createProceduralMemory(step): void`

Creates procedural memory for a step.

```typescript
createProceduralMemory(step: number): void
```

##### `getMemoryStats(): MemoryStats`

Gets memory statistics.

```typescript
interface MemoryStats {
  agentId: string;
  memoryInterval: number;
  currentMessageCount: number;
  currentTokenCount: number;
}
```

##### `shouldCreateMemory(step): boolean`

Determines if memory should be created for a step.

```typescript
shouldCreateMemory(step: number): boolean
```

## Utility Functions

### Time Execution Wrappers

```typescript
function timeExecutionAsyncWrapper<T extends (...args: any[]) => Promise<any>>(
  fn: T,
  label: string
): T;

function timeExecutionSyncWrapper<T extends (...args: any[]) => any>(
  fn: T,
  label: string
): T;
```

### Environment Utilities

```typescript
function checkEnvVariables(variables: string[]): boolean;
```

### Element Highlighting

```typescript
function highlightElements(elementMap: Map<number, any>, index: number): void;
function removeHighlights(document: Document): void;
```

## Error Handling

### AgentError

Base error class for agent-related errors.

```typescript
class AgentError extends Error {
  static formatError(error: Error, includeTrace?: boolean): string;
}
```

### Common Error Types

```typescript
// Browser connection errors
class BrowserConnectionError extends AgentError {
  constructor(message: string);
}

// Action execution errors
class ActionExecutionError extends AgentError {
  constructor(action: string, message: string);
}

// LLM communication errors
class LLMError extends AgentError {
  constructor(message: string, statusCode?: number);
}

// Memory system errors
class MemoryError extends AgentError {
  constructor(message: string);
}
```

### Error Handling Best Practices

```typescript
try {
  const history = await agent.run();
  if (history.isSuccessful()) {
    console.log('Success:', history.finalResult());
  } else {
    console.log('Failed:', history.errors());
  }
} catch (error) {
  if (error instanceof BrowserConnectionError) {
    // Handle browser connection issues
    console.error('Browser connection failed:', error.message);
  } else if (error instanceof ActionExecutionError) {
    // Handle action execution issues
    console.error('Action failed:', error.message);
  } else {
    // Handle other errors
    console.error('Unexpected error:', error);
  }
} finally {
  await agent.close();
}
```

## Type Definitions

### Common Types

```typescript
type ToolCallingMethod = 'auto' | 'function_calling' | 'raw' | undefined;

type BaseChatModel = {
  ainvoke(messages: BaseMessage[]): Promise<any>;
  invoke(messages: BaseMessage[]): any;
  [key: string]: any;
};

type AgentHookFunc<Context = any> = (agent: Agent<Context>) => Promise<void>;

type StepCallback<Context = any> = (
  state: BrowserState, 
  output: AgentOutput, 
  step: number
) => void | Promise<void>;

type DoneCallback = (history: AgentHistoryList) => void | Promise<void>;

type StatusCallback = () => Promise<boolean>;
```

This API reference covers the core functionality of browser-use-ts. For additional examples and usage patterns, see the [examples directory](../examples/) and [README.md](../README.md).