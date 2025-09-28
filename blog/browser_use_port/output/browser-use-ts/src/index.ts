// Main entry point for browser-use TypeScript library

// Core Agent functionality
export { Agent } from './agent/service';
export type { AgentConstructorOptions, AgentHookFunc, StepCallback, DoneCallback, StatusCallback } from './agent/service';

// Agent types and interfaces
export {
  AgentError,
  REQUIRED_LLM_API_ENV_VARS
} from './agent/views';

export type {
  AgentSettings,
  AgentState, 
  AgentOutput,
  AgentHistory,
  AgentHistoryList,
  AgentStepInfo,
  ActionResult,
  StepMetadata,
  AgentBrain,
  ToolCallingMethod,
  BaseChatModel
} from './agent/views';

// Agent components
export { SystemPrompt, AgentMessagePrompt, PlannerPrompt } from './agent/prompts';
export type { 
  SystemMessage, 
  HumanMessage, 
  AssistantMessage, 
  ChatMessage
} from './agent/prompts';

export { MessageManager } from './agent/message-manager/service';
export type { MessageManagerSettings } from './agent/message-manager/service';

export { Memory } from './agent/memory/service';
export type { MemoryConfig, MemoryConfigImpl } from './agent/memory/views';

// Browser functionality
export { Browser } from './browser/browser';
export { BrowserContext } from './browser/context';
export type { 
  BrowserConfig, 
  BrowserContextConfig,
  BrowserState,
  BrowserStateHistory
} from './browser/views';

// Controller functionality  
export { Controller } from './controller/service';
export { Registry } from './controller/registry/service';
export type { 
  ActionRegistry,
  ActionModel,
  RegisteredAction,
  ActionFunction,
  PageFilter
} from './controller/registry/views';

// DOM processing
export { DOMProcessor } from './dom/processor/service';
export { ElementTreeProcessor } from './dom/element-tree-processor/service';
export { HistoryTreeProcessor } from './dom/history-tree-processor/service';
export type {
  DOMElement,
  DOMElementNode,
  SelectorMap,
  ElementTreeState,
  ProcessedDOMElement
} from './dom/views';

// Utilities
export { 
  timeExecutionAsyncWrapper,
  timeExecutionSyncWrapper,
  checkEnvVariables,
  highlightElements,
  removeHighlights
} from './utils';

// Telemetry (optional - users may want to disable)
export { ProductTelemetry, telemetry } from './telemetry/service';
export {
  createAgentStepTelemetryEvent,
  createAgentRunTelemetryEvent,
  createAgentEndTelemetryEvent,
  createControllerRegisteredFunctionsTelemetryEvent
} from './telemetry/views';

export type {
  BaseTelemetryEvent,
  AgentStepTelemetryEvent,
  AgentRunTelemetryEvent, 
  AgentEndTelemetryEvent,
  ControllerRegisteredFunctionsTelemetryEvent
} from './telemetry/views';

// Re-export commonly used external dependencies for convenience
export { z } from 'zod';

// Version information
export const VERSION = '1.0.0-typescript';

// Default exports for common use cases
import { Agent } from './agent/service';
export default Agent;