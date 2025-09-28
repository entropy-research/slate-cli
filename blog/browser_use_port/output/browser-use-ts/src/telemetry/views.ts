import { z } from 'zod';

// Base telemetry event interface
export interface BaseTelemetryEvent {
  readonly name: string;
  readonly properties: Record<string, any>;
}

// Schemas for validation
export const RegisteredFunctionSchema = z.object({
  name: z.string(),
  params: z.record(z.any()),
});

export const ControllerRegisteredFunctionsTelemetryEventSchema = z.object({
  registeredFunctions: z.array(RegisteredFunctionSchema),
  name: z.string().default('controller_registered_functions'),
});

export const AgentStepTelemetryEventSchema = z.object({
  agentId: z.string(),
  step: z.number(),
  stepError: z.array(z.string()),
  consecutiveFailures: z.number(),
  actions: z.array(z.record(z.any())),
  name: z.string().default('agent_step'),
});

export const AgentRunTelemetryEventSchema = z.object({
  agentId: z.string(),
  useVision: z.boolean(),
  task: z.string(),
  modelName: z.string(),
  chatModelLibrary: z.string(),
  version: z.string(),
  source: z.string(),
  name: z.string().default('agent_run'),
});

export const AgentEndTelemetryEventSchema = z.object({
  agentId: z.string(),
  steps: z.number(),
  maxStepsReached: z.boolean(),
  isDone: z.boolean(),
  success: z.boolean().optional(),
  totalInputTokens: z.number(),
  totalDurationSeconds: z.number(),
  errors: z.array(z.string().optional()),
  name: z.string().default('agent_end'),
});

// TypeScript types derived from schemas
export type RegisteredFunction = z.infer<typeof RegisteredFunctionSchema>;
export type ControllerRegisteredFunctionsTelemetryEvent = z.infer<typeof ControllerRegisteredFunctionsTelemetryEventSchema>;
export type AgentStepTelemetryEvent = z.infer<typeof AgentStepTelemetryEventSchema>;
export type AgentRunTelemetryEvent = z.infer<typeof AgentRunTelemetryEventSchema>;
export type AgentEndTelemetryEvent = z.infer<typeof AgentEndTelemetryEventSchema>;

// Implementation classes
export class RegisteredFunctionImpl implements RegisteredFunction {
  name: string;
  params: Record<string, any>;

  constructor(data: RegisteredFunction) {
    this.name = data.name;
    this.params = data.params;
  }
}

export class ControllerRegisteredFunctionsTelemetryEventImpl implements ControllerRegisteredFunctionsTelemetryEvent, BaseTelemetryEvent {
  registeredFunctions: RegisteredFunction[];
  name: string = 'controller_registered_functions';

  constructor(data: Omit<ControllerRegisteredFunctionsTelemetryEvent, 'name'>) {
    this.registeredFunctions = data.registeredFunctions;
  }

  get properties(): Record<string, any> {
    return {
      registeredFunctions: this.registeredFunctions,
    };
  }
}

export class AgentStepTelemetryEventImpl implements AgentStepTelemetryEvent, BaseTelemetryEvent {
  agentId: string;
  step: number;
  stepError: string[];
  consecutiveFailures: number;
  actions: Array<Record<string, any>>;
  name: string = 'agent_step';

  constructor(data: Omit<AgentStepTelemetryEvent, 'name'>) {
    this.agentId = data.agentId;
    this.step = data.step;
    this.stepError = data.stepError;
    this.consecutiveFailures = data.consecutiveFailures;
    this.actions = data.actions;
  }

  get properties(): Record<string, any> {
    return {
      agentId: this.agentId,
      step: this.step,
      stepError: this.stepError,
      consecutiveFailures: this.consecutiveFailures,
      actions: this.actions,
    };
  }
}

export class AgentRunTelemetryEventImpl implements AgentRunTelemetryEvent, BaseTelemetryEvent {
  agentId: string;
  useVision: boolean;
  task: string;
  modelName: string;
  chatModelLibrary: string;
  version: string;
  source: string;
  name: string = 'agent_run';

  constructor(data: Omit<AgentRunTelemetryEvent, 'name'>) {
    this.agentId = data.agentId;
    this.useVision = data.useVision;
    this.task = data.task;
    this.modelName = data.modelName;
    this.chatModelLibrary = data.chatModelLibrary;
    this.version = data.version;
    this.source = data.source;
  }

  get properties(): Record<string, any> {
    return {
      agentId: this.agentId,
      useVision: this.useVision,
      task: this.task,
      modelName: this.modelName,
      chatModelLibrary: this.chatModelLibrary,
      version: this.version,
      source: this.source,
    };
  }
}

export class AgentEndTelemetryEventImpl implements AgentEndTelemetryEvent, BaseTelemetryEvent {
  agentId: string;
  steps: number;
  maxStepsReached: boolean;
  isDone: boolean;
  success?: boolean;
  totalInputTokens: number;
  totalDurationSeconds: number;
  errors: Array<string | undefined>;
  name: string = 'agent_end';

  constructor(data: Omit<AgentEndTelemetryEvent, 'name'>) {
    this.agentId = data.agentId;
    this.steps = data.steps;
    this.maxStepsReached = data.maxStepsReached;
    this.isDone = data.isDone;
    this.success = data.success;
    this.totalInputTokens = data.totalInputTokens;
    this.totalDurationSeconds = data.totalDurationSeconds;
    this.errors = data.errors;
  }

  get properties(): Record<string, any> {
    return {
      agentId: this.agentId,
      steps: this.steps,
      maxStepsReached: this.maxStepsReached,
      isDone: this.isDone,
      success: this.success,
      totalInputTokens: this.totalInputTokens,
      totalDurationSeconds: this.totalDurationSeconds,
      errors: this.errors,
    };
  }
}

// Factory functions for creating telemetry events
export function createControllerRegisteredFunctionsTelemetryEvent(
  registeredFunctions: RegisteredFunction[]
): ControllerRegisteredFunctionsTelemetryEventImpl {
  return new ControllerRegisteredFunctionsTelemetryEventImpl({ registeredFunctions });
}

export function createAgentStepTelemetryEvent(
  data: Omit<AgentStepTelemetryEvent, 'name'>
): AgentStepTelemetryEventImpl {
  return new AgentStepTelemetryEventImpl(data);
}

export function createAgentRunTelemetryEvent(
  data: Omit<AgentRunTelemetryEvent, 'name'>
): AgentRunTelemetryEventImpl {
  return new AgentRunTelemetryEventImpl(data);
}

export function createAgentEndTelemetryEvent(
  data: Omit<AgentEndTelemetryEvent, 'name'>
): AgentEndTelemetryEventImpl {
  return new AgentEndTelemetryEventImpl(data);
}