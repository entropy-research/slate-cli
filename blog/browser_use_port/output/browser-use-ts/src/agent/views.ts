import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs/promises';
import * as path from 'path';
import { BrowserStateHistory } from '../browser/views';
import { ActionModel } from '../controller/registry/views';
import { SelectorMap, DOMElementNode } from '../dom/views';

// Types for LLM integration
export type ToolCallingMethod = 'function_calling' | 'json_mode' | 'raw' | 'auto';

export interface BaseChatModel {
  // Interface for LLM models - will be implemented by specific LLM providers
  invoke(input: string): Promise<any>;
  ainvoke?(input: string): Promise<any>;
}

export const REQUIRED_LLM_API_ENV_VARS: Record<string, string[]> = {
  'ChatOpenAI': ['OPENAI_API_KEY'],
  'AzureChatOpenAI': ['AZURE_OPENAI_ENDPOINT', 'AZURE_OPENAI_KEY'],
  'ChatBedrockConverse': ['ANTHROPIC_API_KEY'],
  'ChatAnthropic': ['ANTHROPIC_API_KEY'],
  'ChatGoogleGenerativeAI': ['GEMINI_API_KEY'],
  'ChatDeepSeek': ['DEEPSEEK_API_KEY'],
  'ChatOllama': [],
  'ChatGrok': ['GROK_API_KEY'],
};

// Zod schemas for validation
export const AgentSettingsSchema = z.object({
  useVision: z.boolean().default(true),
  useVisionForPlanner: z.boolean().default(false),
  saveConversationPath: z.string().optional(),
  saveConversationPathEncoding: z.string().optional().default('utf-8'),
  maxFailures: z.number().default(3),
  retryDelay: z.number().default(10),
  maxInputTokens: z.number().default(128000),
  validateOutput: z.boolean().default(false),
  messageContext: z.string().optional(),
  generateGif: z.union([z.boolean(), z.string()]).default(false),
  availableFilePaths: z.array(z.string()).optional(),
  overrideSystemMessage: z.string().optional(),
  extendSystemMessage: z.string().optional(),
  includeAttributes: z.array(z.string()).default([
    'title',
    'type',
    'name',
    'role',
    'tabindex',
    'aria-label',
    'placeholder',
    'value',
    'alt',
    'aria-expanded',
  ]),
  maxActionsPerStep: z.number().default(10),
  toolCallingMethod: z.enum(['function_calling', 'json_mode', 'raw', 'auto']).optional().default('auto'),
  pageExtractionLlm: z.any().optional(), // BaseChatModel
  plannerLlm: z.any().optional(), // BaseChatModel
  plannerInterval: z.number().default(1),
  isPlannerReasoning: z.boolean().default(false),
  extendPlannerSystemMessage: z.string().optional(),
  savePlaywrightScriptPath: z.string().optional(),
});

export const ActionResultSchema = z.object({
  isDone: z.boolean().optional().default(false),
  success: z.boolean().optional(),
  extractedContent: z.string().optional(),
  error: z.string().optional(),
  includeInMemory: z.boolean().default(false),
});

export const StepMetadataSchema = z.object({
  stepStartTime: z.number(),
  stepEndTime: z.number(),
  inputTokens: z.number(),
  stepNumber: z.number(),
});

export const AgentBrainSchema = z.object({
  evaluationPreviousGoal: z.string(),
  memory: z.string(),
  nextGoal: z.string(),
});

export const AgentOutputSchema = z.object({
  currentState: AgentBrainSchema,
  action: z.array(z.any()).min(1), // ActionModel array
});

export const AgentHistorySchema = z.object({
  modelOutput: AgentOutputSchema.optional(),
  result: z.array(ActionResultSchema),
  state: z.any(), // BrowserStateHistory
  metadata: StepMetadataSchema.optional(),
});

export const AgentStateSchema = z.object({
  agentId: z.string().default(() => uuidv4()),
  nSteps: z.number().default(1),
  consecutiveFailures: z.number().default(0),
  lastResult: z.array(ActionResultSchema).optional(),
  history: z.any(), // AgentHistoryList
  lastPlan: z.string().optional(),
  paused: z.boolean().default(false),
  stopped: z.boolean().default(false),
  messageManagerState: z.any(), // MessageManagerState
});

// TypeScript types derived from schemas
export type AgentSettings = z.infer<typeof AgentSettingsSchema>;
export type ActionResult = z.infer<typeof ActionResultSchema>;
export type StepMetadata = z.infer<typeof StepMetadataSchema>;
export type AgentBrain = z.infer<typeof AgentBrainSchema>;
export type AgentOutput = z.infer<typeof AgentOutputSchema>;
export type AgentHistory = z.infer<typeof AgentHistorySchema>;
export type AgentState = z.infer<typeof AgentStateSchema>;

// Interface for DOM History Element
export interface DOMHistoryElement {
  toDict(): Record<string, any>;
}

// Classes and implementations
export class AgentStepInfo {
  stepNumber: number;
  maxSteps: number;

  constructor(stepNumber: number, maxSteps: number) {
    this.stepNumber = stepNumber;
    this.maxSteps = maxSteps;
  }

  isLastStep(): boolean {
    return this.stepNumber >= this.maxSteps - 1;
  }
}

export class StepMetadataImpl implements StepMetadata {
  stepStartTime: number;
  stepEndTime: number;
  inputTokens: number;
  stepNumber: number;

  constructor(data: StepMetadata) {
    this.stepStartTime = data.stepStartTime;
    this.stepEndTime = data.stepEndTime;
    this.inputTokens = data.inputTokens;
    this.stepNumber = data.stepNumber;
  }

  get durationSeconds(): number {
    return this.stepEndTime - this.stepStartTime;
  }
}

export class ActionResultImpl implements ActionResult {
  isDone?: boolean;
  success?: boolean;
  extractedContent?: string;
  error?: string;
  includeInMemory: boolean;

  constructor(data: Partial<ActionResult> = {}) {
    this.isDone = data.isDone ?? false;
    this.success = data.success;
    this.extractedContent = data.extractedContent;
    this.error = data.error;
    this.includeInMemory = data.includeInMemory ?? false;
  }

  toJSON(): Record<string, any> {
    return {
      isDone: this.isDone,
      success: this.success,
      extractedContent: this.extractedContent,
      error: this.error,
      includeInMemory: this.includeInMemory,
    };
  }
}

export class AgentHistoryImpl implements AgentHistory {
  modelOutput?: AgentOutput;
  result: ActionResult[];
  state: any; // BrowserStateHistory
  metadata?: StepMetadata;

  constructor(data: AgentHistory) {
    this.modelOutput = data.modelOutput;
    this.result = data.result;
    this.state = data.state;
    this.metadata = data.metadata;
  }

  static getInteractedElement(modelOutput: AgentOutput, selectorMap: SelectorMap): (DOMHistoryElement | null)[] {
    const elements: (DOMHistoryElement | null)[] = [];
    
    for (const action of modelOutput.action) {
      const actionModel = action as ActionModel;
      const index = actionModel.getIndex();
      
      if (index !== null && index in selectorMap) {
        const element = selectorMap[index];
        // Convert DOM element to history element (implementation would need HistoryTreeProcessor)
        elements.push(null); // Placeholder - would need actual conversion logic
      } else {
        elements.push(null);
      }
    }
    
    return elements;
  }

  toJSON(): Record<string, any> {
    let modelOutputDump = null;
    
    if (this.modelOutput) {
      const actionDump = this.modelOutput.action.map(action => {
        if (typeof action === 'object' && action !== null && 'getData' in action) {
          return (action as ActionModel).getData();
        }
        return action;
      });
      
      modelOutputDump = {
        currentState: this.modelOutput.currentState,
        action: actionDump,
      };
    }

    return {
      modelOutput: modelOutputDump,
      result: this.result.map(r => {
        if (r instanceof ActionResultImpl) {
          return r.toJSON();
        }
        return r;
      }),
      state: this.state,
      metadata: this.metadata,
    };
  }
}

export class AgentHistoryList {
  history: AgentHistory[];

  constructor(history: AgentHistory[] = []) {
    this.history = history;
  }

  // Method needed by MessageManager for message handling
  addMessage(message: any, metadata: any, position?: number): void {
    // For now, this is a placeholder implementation
    // The MessageManager might need its own message history structure
    // but adding this method to prevent the immediate error
    console.debug('AgentHistoryList.addMessage called - this may need refactoring');
  }

  totalDurationSeconds(): number {
    let total = 0;
    for (const h of this.history) {
      if (h.metadata) {
        const metadata = new StepMetadataImpl(h.metadata);
        total += metadata.durationSeconds;
      }
    }
    return total;
  }

  totalInputTokens(): number {
    let total = 0;
    for (const h of this.history) {
      if (h.metadata) {
        total += h.metadata.inputTokens;
      }
    }
    return total;
  }

  inputTokenUsage(): number[] {
    return this.history
      .filter(h => h.metadata)
      .map(h => h.metadata!.inputTokens);
  }

  toString(): string {
    return `AgentHistoryList(all_results=${JSON.stringify(this.actionResults())}, all_model_outputs=${JSON.stringify(this.modelActions())})`;
  }

  async saveToFile(filepath: string): Promise<void> {
    try {
      const dir = path.dirname(filepath);
      await fs.mkdir(dir, { recursive: true });
      
      const data = this.toJSON();
      await fs.writeFile(filepath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (error) {
      throw error;
    }
  }

  async saveAsPlaywrightScript(
    outputPath: string,
    sensitiveDataKeys?: string[],
    browserConfig?: any,
    contextConfig?: any
  ): Promise<void> {
    try {
      const serializedHistory = this.toJSON().history;
      // This would need the PlaywrightScriptGenerator implementation
      // For now, just create a placeholder
      const scriptContent = this.generateBasicPlaywrightScript(serializedHistory, sensitiveDataKeys);
      
      const dir = path.dirname(outputPath);
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(outputPath, scriptContent, 'utf-8');
    } catch (error) {
      throw error;
    }
  }

  private generateBasicPlaywrightScript(history: any[], sensitiveDataKeys?: string[]): string {
    // Basic Playwright script template
    return `
// Generated Playwright script from agent history
// This is a basic template - full implementation would need PlaywrightScriptGenerator

import { test, expect } from '@playwright/test';

test('generated from agent history', async ({ page }) => {
  // TODO: Implement actual action replay from history
  console.log('History length:', ${history.length});
  ${sensitiveDataKeys ? `// Sensitive data keys: ${sensitiveDataKeys.join(', ')}` : ''}
});
`;
  }

  toJSON(): Record<string, any> {
    return {
      history: this.history.map(h => {
        if (h instanceof AgentHistoryImpl) {
          return h.toJSON();
        }
        return h;
      }),
    };
  }

  static async loadFromFile(filepath: string, outputModel?: any): Promise<AgentHistoryList> {
    const data = await fs.readFile(filepath, 'utf-8');
    const parsed = JSON.parse(data);
    
    // Validate and enrich with custom actions if needed
    for (const h of parsed.history) {
      if (h.modelOutput && outputModel) {
        // Validate against output model if provided
        h.modelOutput = outputModel.parse ? outputModel.parse(h.modelOutput) : h.modelOutput;
      }
      if (!h.state.interactedElement) {
        h.state.interactedElement = null;
      }
    }
    
    return new AgentHistoryList(parsed.history);
  }

  lastAction(): Record<string, any> | null {
    if (this.history.length > 0) {
      const lastHistory = this.history[this.history.length - 1];
      if (lastHistory.modelOutput && lastHistory.modelOutput.action.length > 0) {
        const lastAction = lastHistory.modelOutput.action[lastHistory.modelOutput.action.length - 1];
        if (typeof lastAction === 'object' && lastAction !== null && 'getData' in lastAction) {
          return (lastAction as ActionModel).getData();
        }
        return lastAction;
      }
    }
    return null;
  }

  errors(): (string | null)[] {
    const errors: (string | null)[] = [];
    
    for (const h of this.history) {
      const stepErrors = h.result.filter(r => r.error).map(r => r.error!);
      errors.push(stepErrors.length > 0 ? stepErrors[0] : null);
    }
    
    return errors;
  }

  finalResult(): string | null {
    if (this.history.length > 0) {
      const lastHistory = this.history[this.history.length - 1];
      if (lastHistory.result.length > 0) {
        const lastResult = lastHistory.result[lastHistory.result.length - 1];
        return lastResult.extractedContent || null;
      }
    }
    return null;
  }

  isDone(): boolean {
    if (this.history.length > 0) {
      const lastHistory = this.history[this.history.length - 1];
      if (lastHistory.result.length > 0) {
        const lastResult = lastHistory.result[lastHistory.result.length - 1];
        return lastResult.isDone === true;
      }
    }
    return false;
  }

  isSuccessful(): boolean | null {
    if (this.history.length > 0) {
      const lastHistory = this.history[this.history.length - 1];
      if (lastHistory.result.length > 0) {
        const lastResult = lastHistory.result[lastHistory.result.length - 1];
        if (lastResult.isDone === true) {
          return lastResult.success ?? null;
        }
      }
    }
    return null;
  }

  hasErrors(): boolean {
    return this.errors().some(error => error !== null);
  }

  urls(): (string | null)[] {
    return this.history.map(h => h.state.url || null);
  }

  screenshots(): (string | null)[] {
    return this.history.map(h => h.state.screenshot || null);
  }

  actionNames(): string[] {
    const names: string[] = [];
    const actions = this.modelActions();
    
    for (const action of actions) {
      const keys = Object.keys(action);
      if (keys.length > 0) {
        names.push(keys[0]);
      }
    }
    
    return names;
  }

  modelThoughts(): AgentBrain[] {
    return this.history
      .filter(h => h.modelOutput)
      .map(h => h.modelOutput!.currentState);
  }

  modelOutputs(): AgentOutput[] {
    return this.history
      .filter(h => h.modelOutput)
      .map(h => h.modelOutput!);
  }

  modelActions(): Record<string, any>[] {
    const outputs: Record<string, any>[] = [];
    
    for (const h of this.history) {
      if (h.modelOutput) {
        for (let i = 0; i < h.modelOutput.action.length; i++) {
          const action = h.modelOutput.action[i];
          const interactedElement = h.state.interactedElement?.[i] || null;
          
          let output: Record<string, any>;
          if (typeof action === 'object' && action !== null && 'getData' in action) {
            output = (action as ActionModel).getData();
          } else {
            output = action;
          }
          
          output.interactedElement = interactedElement;
          outputs.push(output);
        }
      }
    }
    
    return outputs;
  }

  actionResults(): ActionResult[] {
    const results: ActionResult[] = [];
    for (const h of this.history) {
      results.push(...h.result.filter(r => r));
    }
    return results;
  }

  extractedContent(): string[] {
    const content: string[] = [];
    for (const h of this.history) {
      content.push(...h.result.filter(r => r.extractedContent).map(r => r.extractedContent!));
    }
    return content;
  }

  modelActionsFiltered(include: string[] = []): Record<string, any>[] {
    const outputs = this.modelActions();
    const result: Record<string, any>[] = [];
    
    for (const output of outputs) {
      const keys = Object.keys(output);
      if (keys.length > 0) {
        const actionName = keys[0];
        if (include.includes(actionName)) {
          result.push(output);
        }
      }
    }
    
    return result;
  }

  numberOfSteps(): number {
    return this.history.length;
  }
}

export class AgentError {
  static readonly VALIDATION_ERROR = 'Invalid model output format. Please follow the correct schema.';
  static readonly RATE_LIMIT_ERROR = 'Rate limit reached. Waiting before retry.';
  static readonly NO_VALID_ACTION = 'No valid action found';

  static formatError(error: Error, includeTrace = false): string {
    let message = '';
    
    // Handle specific error types
    if (error.name === 'ValidationError' || error.message.includes('validation')) {
      return `${AgentError.VALIDATION_ERROR}\nDetails: ${error.message}`;
    }
    
    if (error.message.includes('rate limit') || error.message.includes('RateLimitError')) {
      return AgentError.RATE_LIMIT_ERROR;
    }
    
    if (includeTrace) {
      return `${error.message}\nStacktrace:\n${error.stack || 'No stack trace available'}`;
    }
    
    return error.message;
  }
}