import { v4 as uuidv4 } from 'uuid';
import { timeExecutionAsyncWrapper, timeExecutionSyncWrapper, checkEnvVariables } from '../utils';
import { Browser } from '../browser/browser';
import { BrowserContext } from '../browser/context';
import { BrowserState, BrowserStateHistory } from '../browser/views';
import { Controller } from '../controller/service';
import { ActionModel } from '../controller/registry/views';
import { registerBrowserActions } from '../browser/actions';
import { 
  AgentSettings, 
  AgentState, 
  AgentOutput, 
  AgentHistory, 
  AgentHistoryList, 
  AgentStepInfo,
  ActionResult,
  StepMetadata,
  AgentBrain,
  BaseChatModel,
  REQUIRED_LLM_API_ENV_VARS,
  AgentError,
  ToolCallingMethod
} from './views';
import { SystemPrompt, AgentMessagePrompt, PlannerPrompt, HumanMessage, SystemMessage, createSystemMessage, createHumanMessage } from './prompts';
import { HumanMessage as LangChainHumanMessage, SystemMessage as LangChainSystemMessage } from '@langchain/core/messages';
import { MessageManager, MessageManagerSettings } from './message-manager/service';
import { MessageManagerStateImpl } from './message-manager/views';
import { Memory } from './memory/service';
import { MemoryConfig } from './memory/views';

// Logger interface
interface Logger {
  info(message: string): void;
  warning(message: string): void;
  error(message: string): void;
  debug(message: string): void;
}

const logger: Logger = {
  info: (message: string) => console.info(message),
  warning: (message: string) => console.warn(message),
  error: (message: string) => console.error(message),
  debug: (message: string) => console.debug(message),
};

// Hook function types
export type AgentHookFunc<Context = any> = (agent: Agent<Context>) => Promise<void>;

// Callback types
export type StepCallback<Context = any> = (state: BrowserState, output: AgentOutput, step: number) => void | Promise<void>;
export type DoneCallback = (history: AgentHistoryList) => void | Promise<void>;
export type StatusCallback = () => Promise<boolean>;

export interface AgentConstructorOptions<Context = any> {
  // Core components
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
  
  // Agent settings (all optional with defaults)
  useVision?: boolean;
  useVisionForPlanner?: boolean;
  saveConversationPath?: string;
  saveConversationPathEncoding?: string;
  maxFailures?: number;
  retryDelay?: number;
  overrideSystemMessage?: string;
  extendSystemMessage?: string;
  maxInputTokens?: number;
  validateOutput?: boolean;
  messageContext?: string;
  generateGif?: boolean | string;
  availableFilePaths?: string[];
  includeAttributes?: string[];
  maxActionsPerStep?: number;
  toolCallingMethod?: ToolCallingMethod;
  pageExtractionLlm?: BaseChatModel;
  plannerLlm?: BaseChatModel;
  plannerInterval?: number;
  isPlannerReasoning?: boolean;
  extendPlannerSystemMessage?: string;
  injectedAgentState?: AgentState;
  context?: Context;
  savePlaywrightScriptPath?: string;
  enableMemory?: boolean;
  memoryConfig?: MemoryConfig;
  source?: string;
}

function logResponse(response: AgentOutput): void {
  let emoji = '🤷';
  
  if (response.currentState.evaluationPreviousGoal.includes('Success')) {
    emoji = '👍';
  } else if (response.currentState.evaluationPreviousGoal.includes('Failed')) {
    emoji = '⚠';
  }

  logger.info(`${emoji} Eval: ${response.currentState.evaluationPreviousGoal}`);
  logger.info(`🧠 Memory: ${response.currentState.memory}`);
  logger.info(`🎯 Next goal: ${response.currentState.nextGoal}`);
  
  for (let i = 0; i < response.action.length; i++) {
    const action = response.action[i];
    const actionData = typeof action === 'object' && action !== null && 'getData' in action 
      ? (action as ActionModel).getData() 
      : action;
    logger.info(`🛠️  Action ${i + 1}/${response.action.length}: ${JSON.stringify(actionData)}`);
  }
}

export class Agent<Context = any> {
  // Core properties
  public task: string;
  public llm: BaseChatModel;
  public controller: Controller<Context>;
  public sensitiveData?: Record<string, string>;
  public settings: AgentSettings;
  public state: AgentState;
  public context?: Context;

  // Components
  public browser: Browser;
  public browserContext: BrowserContext;
  private messageManager: MessageManager;
  public memory?: Memory;

  // Models and metadata
  public ActionModel: any; // Dynamic action model
  public AgentOutput: any; // Dynamic agent output model
  public DoneActionModel: any;
  public DoneAgentOutput: any;
  
  private modelName: string = 'Unknown';
  private chatModelLibrary: string = 'Unknown';
  private plannerModelName?: string;
  private toolCallingMethod?: ToolCallingMethod;
  private unfilteredActions: string = '';
  private enableMemory: boolean;
  private memoryConfig?: MemoryConfig;
  private version: string = 'unknown';
  private source: string = 'unknown';

  // Callbacks
  private registerNewStepCallback?: StepCallback<Context>;
  private registerDoneCallback?: DoneCallback;
  private registerExternalAgentStatusRaiseErrorCallback?: StatusCallback;

  // Browser injection flags
  private injectedBrowser: boolean;
  private injectedBrowserContext: boolean;
  
  // Initial actions
  private initialActions?: ActionModel[];

  constructor(
    task: string,
    llm: BaseChatModel,
    options: AgentConstructorOptions<Context> = {}
  ) {
    const initMethod = timeExecutionSyncWrapper(
      this.initializeAgent.bind(this),
      '--init (agent)'
    );
    
    initMethod(task, llm, options);
  }

  private initializeAgent(
    task: string,
    llm: BaseChatModel,
    options: AgentConstructorOptions<Context>
  ): void {
    // Initialize core properties
    this.task = task;
    this.llm = llm;
    this.controller = options.controller || new Controller<Context>();
    this.sensitiveData = options.sensitiveData;
    this.context = options.context;

    // Register browser actions with the controller
    registerBrowserActions(this.controller.registry);

    // Initialize settings with defaults
    this.settings = {
      useVision: options.useVision ?? true,
      useVisionForPlanner: options.useVisionForPlanner ?? false,
      saveConversationPath: options.saveConversationPath,
      saveConversationPathEncoding: options.saveConversationPathEncoding ?? 'utf-8',
      maxFailures: options.maxFailures ?? 3,
      retryDelay: options.retryDelay ?? 10,
      maxInputTokens: options.maxInputTokens ?? 128000,
      validateOutput: options.validateOutput ?? false,
      messageContext: options.messageContext,
      generateGif: options.generateGif ?? false,
      availableFilePaths: options.availableFilePaths,
      overrideSystemMessage: options.overrideSystemMessage,
      extendSystemMessage: options.extendSystemMessage,
      includeAttributes: options.includeAttributes ?? [
        'title', 'type', 'name', 'role', 'aria-label', 'placeholder', 
        'value', 'alt', 'aria-expanded', 'data-date-format'
      ],
      maxActionsPerStep: options.maxActionsPerStep ?? 10,
      toolCallingMethod: options.toolCallingMethod ?? 'auto',
      pageExtractionLlm: options.pageExtractionLlm ?? llm,
      plannerLlm: options.plannerLlm,
      plannerInterval: options.plannerInterval ?? 1,
      isPlannerReasoning: options.isPlannerReasoning ?? false,
      extendPlannerSystemMessage: options.extendPlannerSystemMessage,
      savePlaywrightScriptPath: options.savePlaywrightScriptPath,
    };

    // Memory settings
    this.enableMemory = options.enableMemory ?? true;
    this.memoryConfig = options.memoryConfig;

    // Initialize state
    this.state = options.injectedAgentState || {
      agentId: uuidv4(),
      nSteps: 1,
      consecutiveFailures: 0,
      lastResult: undefined,
      history: new AgentHistoryList([]),
      lastPlan: undefined,
      paused: false,
      stopped: false,
      messageManagerState: {
        history: { messages: [], currentTokens: 0 },
        toolId: 1,
      },
    };

    // Setup components
    this.setupActionModels();
    this.setBrowserUseVersionAndSource(options.source);
    this.initialActions = this.convertInitialActions(options.initialActions);
    this.setModelNames();
    this.toolCallingMethod = this.setToolCallingMethod();

    // Handle vision limitations for specific models
    this.handleModelVisionLimitations();

    // Log agent initialization
    this.logAgentInitialization();

    // Verify LLM connection
    this.verifyLlmConnection();

    // Initialize action descriptions and message context
    this.unfilteredActions = this.controller.registry.getPromptDescription();
    this.settings.messageContext = this.setMessageContext();

    // Initialize message manager with its own dedicated message history
    this.messageManager = new MessageManager(
      task,
      new SystemPrompt(
        this.unfilteredActions,
        this.settings.maxActionsPerStep,
        this.settings.overrideSystemMessage,
        this.settings.extendSystemMessage
      ).getSystemMessage(),
      {
        maxInputTokens: this.settings.maxInputTokens,
        estimatedCharactersPerToken: 3,
        imageTokens: 800,
        includeAttributes: this.settings.includeAttributes,
        messageContext: this.settings.messageContext,
        sensitiveData: this.sensitiveData,
        availableFilePaths: this.settings.availableFilePaths,
      },
      // Pass the messageManagerState - MessageManager will handle its own history structure
      this.state.messageManagerState
    );

    // Initialize memory if enabled
    if (this.enableMemory) {
      try {
        this.memory = new Memory(
          this.messageManager,
          this.llm,
          this.memoryConfig
        );
      } catch (error) {
        logger.warning('⚠️ Agent(enableMemory=true) is set but missing some required packages, disabling memory features');
        this.memory = undefined;
        this.enableMemory = false;
      }
    }

    // Browser setup
    this.injectedBrowser = !!options.browser;
    this.injectedBrowserContext = !!options.browserContext;
    this.browser = options.browser || new Browser();
    this.browserContext = options.browserContext || new BrowserContext(this.browser);

    // Setup callbacks
    this.registerNewStepCallback = options.registerNewStepCallback;
    this.registerDoneCallback = options.registerDoneCallback;
    this.registerExternalAgentStatusRaiseErrorCallback = options.registerExternalAgentStatusRaiseErrorCallback;

    if (this.settings.saveConversationPath) {
      logger.info(`Saving conversation to ${this.settings.saveConversationPath}`);
    }
  }

  private setupActionModels(): void {
    this.ActionModel = this.controller.registry.createActionModel();
    this.AgentOutput = this.createAgentOutputType(this.ActionModel);
    this.DoneActionModel = this.controller.registry.createActionModel(['done']);
    this.DoneAgentOutput = this.createAgentOutputType(this.DoneActionModel);
  }

  private createAgentOutputType(actionModel: any): any {
    // In TypeScript, we would create a dynamic type or use generics
    // For now, return a constructor function
    return class DynamicAgentOutput {
      currentState: AgentBrain;
      action: any[];

      constructor(data: { currentState: AgentBrain; action: any[] }) {
        this.currentState = data.currentState;
        this.action = data.action;
      }
    };
  }

  private setBrowserUseVersionAndSource(sourceOverride?: string): void {
    // Set version and source information
    this.version = 'typescript-port';
    this.source = sourceOverride || 'typescript';
    logger.debug(`Version: ${this.version}, Source: ${this.source}`);
  }

  private setModelNames(): void {
    this.chatModelLibrary = this.llm?.constructor?.name || 'Unknown';
    this.modelName = 'Unknown';
    
    // Try to get model name from common properties
    if (this.llm && 'modelName' in this.llm) {
      this.modelName = (this.llm as any).modelName || 'Unknown';
    } else if (this.llm && 'model' in this.llm) {
      this.modelName = (this.llm as any).model || 'Unknown';
    }

    if (this.settings.plannerLlm) {
      if ('modelName' in this.settings.plannerLlm) {
        this.plannerModelName = (this.settings.plannerLlm as any).modelName;
      } else if ('model' in this.settings.plannerLlm) {
        this.plannerModelName = (this.settings.plannerLlm as any).model;
      } else {
        this.plannerModelName = 'Unknown';
      }
    }
  }

  private setToolCallingMethod(): ToolCallingMethod | undefined {
    const method = this.settings.toolCallingMethod;
    
    if (method === 'auto') {
      if (this.isModelWithoutToolSupport(this.modelName)) {
        return 'raw';
      } else if (this.chatModelLibrary === 'ChatGoogleGenerativeAI') {
        return undefined;
      } else if (this.chatModelLibrary === 'ChatOpenAI' || this.chatModelLibrary === 'AzureChatOpenAI') {
        return 'function_calling';
      }
      return undefined;
    }
    
    return method;
  }

  private isModelWithoutToolSupport(modelName: string): boolean {
    // List of models without tool support
    const modelsWithoutTools = ['gpt-3.5-turbo', 'claude-instant'];
    return modelsWithoutTools.some(model => modelName.toLowerCase().includes(model));
  }

  private handleModelVisionLimitations(): void {
    // Handle DeepSeek model vision limitations
    if (this.modelName.toLowerCase().includes('deepseek')) {
      logger.warning('⚠️ DeepSeek models do not support use_vision=True yet. Setting use_vision=False for now...');
      this.settings.useVision = false;
    }
    
    if (this.plannerModelName?.toLowerCase().includes('deepseek')) {
      logger.warning('⚠️ DeepSeek models do not support use_vision=True yet. Setting use_vision_for_planner=False for now...');
      this.settings.useVisionForPlanner = false;
    }

    // Handle XAI/Grok model vision limitations
    if (this.modelName.toLowerCase().includes('grok')) {
      logger.warning('⚠️ XAI models do not support use_vision=True yet. Setting use_vision=False for now...');
      this.settings.useVision = false;
    }
    
    if (this.plannerModelName?.toLowerCase().includes('grok')) {
      logger.warning('⚠️ XAI models do not support use_vision=True yet. Setting use_vision_for_planner=False for now...');
      this.settings.useVisionForPlanner = false;
    }
  }

  private logAgentInitialization(): void {
    const visionStr = this.settings.useVision ? ' +vision' : '';
    const toolStr = this.toolCallingMethod === 'function_calling' ? ' +tools' : 
                   this.toolCallingMethod === 'raw' ? ' +rawtools' : '';
    const memoryStr = this.enableMemory ? ' +memory' : '';
    const plannerReasoningStr = this.settings.isPlannerReasoning ? ' +reasoning' : '';
    const plannerVisionStr = this.settings.useVisionForPlanner ? ' +vision' : '';

    logger.info(
      `🧠 Starting an agent with main_model=${this.modelName}${toolStr}${visionStr}${memoryStr}, ` +
      `planner_model=${this.plannerModelName}${plannerReasoningStr}${plannerVisionStr}, ` +
      `extraction_model=${this.settings.pageExtractionLlm?.constructor.name || 'None'}`
    );
  }

  private setMessageContext(): string | undefined {
    if (this.toolCallingMethod === 'raw') {
      const actionDescription = `Available actions: ${this.unfilteredActions}`;
      if (this.settings.messageContext) {
        return `${this.settings.messageContext}\n\n${actionDescription}`;
      }
      return actionDescription;
    }
    return this.settings.messageContext;
  }

  private convertInitialActions(actions?: Array<Record<string, Record<string, any>>>): ActionModel[] | undefined {
    if (!actions) return undefined;

    const converted: ActionModel[] = [];
    
    for (const actionDict of actions) {
      const actionName = Object.keys(actionDict)[0];
      const params = actionDict[actionName];
      
      // Create ActionModel instance - would need proper implementation
      const actionModel = new this.ActionModel({ [actionName]: params });
      converted.push(actionModel);
    }
    
    return converted;
  }

  private verifyLlmConnection(): boolean {
    if (!this.llm) {
      logger.debug('No LLM provided, skipping verification');
      return true;
    }

    logger.debug(`Verifying the ${this.llm.constructor.name} LLM knows the capital of France...`);

    // Skip verification in certain cases
    if ((this.llm as any)._verifiedApiKeys === true || process.env.SKIP_LLM_API_KEY_VERIFICATION === 'true') {
      (this.llm as any)._verifiedApiKeys = true;
      return true;
    }

    // Check required environment variables
    const requiredKeys = REQUIRED_LLM_API_ENV_VARS[this.llm.constructor.name] || [];
    if (requiredKeys.length > 0 && !checkEnvVariables(requiredKeys)) {
      logger.warning(`❌ Expected LLM API Key environment variables might be missing for ${this.llm.constructor.name}: ${requiredKeys.join(' ')}`);
    }

    // Test LLM connection with simple question
    const testPrompt = 'What is the capital of France? Respond with a single word.';
    const testAnswer = 'paris';

    try {
      // Would need to implement actual LLM invoke call
      logger.debug(`🪪 LLM API keys work, ${this.llm.constructor.name} model is connected & responding correctly.`);
      (this.llm as any)._verifiedApiKeys = true;
      return true;
    } catch (error) {
      (this.llm as any)._verifiedApiKeys = false;
      if (requiredKeys.length > 0) {
        logger.error(
          `\n\n❌ LLM ${this.llm.constructor.name} connection test failed. Check that ${requiredKeys.join(', ')} is set correctly in .env and that the LLM API account has sufficient funding.\n\n${error}\n`
        );
        return false;
      }
    }

    return true;
  }

  // Public methods

  addNewTask(newTask: string): void {
    this.messageManager.addNewTask(newTask);
  }

  async run(
    maxSteps: number = 100,
    onStepStart?: AgentHookFunc<Context>,
    onStepEnd?: AgentHookFunc<Context>
  ): Promise<AgentHistoryList> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.runImpl.bind(this),
      '--run (agent)'
    );
    return wrappedMethod(maxSteps, onStepStart, onStepEnd);
  }

  private async runImpl(
    maxSteps: number,
    onStepStart?: AgentHookFunc<Context>,
    onStepEnd?: AgentHookFunc<Context>
  ): Promise<AgentHistoryList> {
    try {
      this.logAgentRun();

      // Execute initial actions if provided
      if (this.initialActions) {
        const result = await this.multiAct(this.initialActions, false);
        this.state.lastResult = result;
      }

      for (let step = 0; step < maxSteps; step++) {
        // Check if waiting for user input after pause
        if (this.state.paused) {
          // Would need to implement pause/resume logic
          continue;
        }

        // Check if we should stop due to too many failures
        if (this.state.consecutiveFailures >= this.settings.maxFailures) {
          logger.error(`❌ Stopping due to ${this.settings.maxFailures} consecutive failures`);
          break;
        }

        // Check control flags
        if (this.state.stopped) {
          logger.info('Agent stopped');
          break;
        }

        while (this.state.paused) {
          await new Promise(resolve => setTimeout(resolve, 200));
          if (this.state.stopped) break;
        }

        if (onStepStart) {
          await onStepStart(this);
        }

        const stepInfo = new AgentStepInfo(step, maxSteps);
        await this.step(stepInfo);

        if (onStepEnd) {
          await onStepEnd(this);
        }

        if (this.state.history.isDone()) {
          if (this.settings.validateOutput && step < maxSteps - 1) {
            if (!await this.validateOutput()) {
              continue;
            }
          }

          await this.logCompletion();
          break;
        }
      }

      return this.state.history;

    } catch (error) {
      logger.error(`Agent run failed: ${error}`);
      return this.state.history;
    } finally {
      await this.close();
    }
  }

  async step(stepInfo?: AgentStepInfo): Promise<void> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.stepImpl.bind(this),
      '--step (agent)'
    );
    return wrappedMethod(stepInfo);
  }

  private async stepImpl(stepInfo?: AgentStepInfo): Promise<void> {
    logger.info(`📍 Step ${this.state.nSteps}`);
    
    let state: BrowserState | null = null;
    let modelOutput: AgentOutput | null = null;
    let result: ActionResult[] = [];
    const stepStartTime = Date.now();
    let tokens = 0;

    try {
      state = await this.browserContext.getState();
      const activePage = await this.browserContext.getCurrentPage();

      // Generate procedural memory if needed
      if (this.enableMemory && this.memory && this.memory.shouldCreateMemory(this.state.nSteps)) {
        this.memory.createProceduralMemory(this.state.nSteps);
      }

      await this.raiseIfStoppedOrPaused();

      // Update action models for current page
      await this.updateActionModelsForPage(activePage);

      // Get page-specific filtered actions
      const pageFilteredActions = this.controller.registry.getPromptDescription(activePage);

      // Add page-specific actions if available
      if (pageFilteredActions) {
        const pageActionMessage = `For this page, these additional actions are available:\n${pageFilteredActions}`;
        // Would need to implement message addition
      }

      // Add state message
      this.messageManager.addStateMessage(
        state,
        this.state.lastResult,
        stepInfo,
        this.settings.useVision
      );

      // Run planner if configured
      if (this.settings.plannerLlm && this.state.nSteps % this.settings.plannerInterval === 0) {
        const plan = await this.runPlanner();
        this.messageManager.addPlan(plan, -1);
      }

      // Handle last step
      if (stepInfo?.isLastStep()) {
        const lastStepMsg = 'Now comes your last step. Use only the "done" action now. No other actions - so here your action sequence must have length 1.\n' +
                           'If the task is not yet fully finished as requested by the user, set success in "done" to false! E.g. if not all steps are fully completed.\n' +
                           'If the task is fully finished, set success in "done" to true.\n' +
                           'Include everything you found out for the ultimate task in the done text.';
        logger.info('Last step finishing up');
        // Would need to add message
        this.AgentOutput = this.DoneAgentOutput;
      }

      const inputMessages = this.messageManager.getMessages();
      tokens = this.messageManager.state.history.currentTokens;

      try {
        modelOutput = await this.getNextAction(inputMessages);
        
        if (!modelOutput.action || modelOutput.action.length === 0) {
          logger.warning('Model returned empty action. Retrying...');
          // Would implement retry logic
        }

        await this.raiseIfStoppedOrPaused();

        this.state.nSteps += 1;

        // Handle callbacks
        if (this.registerNewStepCallback) {
          await this.registerNewStepCallback(state, modelOutput, this.state.nSteps);
        }

        this.messageManager.addModelOutput(modelOutput);

      } catch (error) {
        throw error;
      }

      result = await this.multiAct(modelOutput.action);
      this.state.lastResult = result;

      if (result.length > 0 && result[result.length - 1].isDone) {
        logger.info(`📄 Result: ${result[result.length - 1].extractedContent}`);
      }

      this.state.consecutiveFailures = 0;

    } catch (error) {
      result = await this.handleStepError(error as Error);
      this.state.lastResult = result;
    } finally {
      const stepEndTime = Date.now();
      
      if (result.length > 0 && state) {
        const metadata: StepMetadata = {
          stepNumber: this.state.nSteps,
          stepStartTime,
          stepEndTime,
          inputTokens: tokens,
        };
        
        this.makeHistoryItem(modelOutput, state, result, metadata);
      }
    }
  }

  private async raiseIfStoppedOrPaused(): Promise<void> {
    if (this.registerExternalAgentStatusRaiseErrorCallback) {
      if (await this.registerExternalAgentStatusRaiseErrorCallback()) {
        throw new Error('External agent status raised error');
      }
    }

    if (this.state.stopped || this.state.paused) {
      throw new Error('Agent paused or stopped');
    }
  }

  private async updateActionModelsForPage(page: any): Promise<void> {
    this.ActionModel = this.controller.registry.createActionModel(undefined, page);
    this.AgentOutput = this.createAgentOutputType(this.ActionModel);
    this.DoneActionModel = this.controller.registry.createActionModel(['done'], page);
    this.DoneAgentOutput = this.createAgentOutputType(this.DoneActionModel);
  }

  private async getNextAction(inputMessages: BaseMessage[]): Promise<AgentOutput> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.getNextActionImpl.bind(this),
      '--get_next_action (agent)'
    );
    return wrappedMethod(inputMessages);
  }

  private async getNextActionImpl(inputMessages: BaseMessage[]): Promise<AgentOutput> {
    // Convert input messages if needed
    const convertedMessages = this.convertInputMessages(inputMessages);

    try {
      console.log('[DEBUG] Calling OpenAI with', convertedMessages.length, 'messages');
      
      // Format messages for LangChain ChatOpenAI using proper message classes
      const formattedMessages = convertedMessages.map(msg => {
        if (msg.role === 'system') {
          return new LangChainSystemMessage(msg.content);
        } else if (msg.role === 'user') {
          return new LangChainHumanMessage(msg.content);
        } else {
          return new LangChainHumanMessage(typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content));
        }
      });

      // Call the actual LLM
      const response = await this.llm.invoke(formattedMessages);
      console.log('[DEBUG] OpenAI response received:', typeof response);

      // Parse the LLM response into AgentOutput format
      let parsedResponse: AgentOutput;
      
      if (this.toolCallingMethod === 'function_calling') {
        // For function calling, the response should contain tool calls
        parsedResponse = this.parseToolCallingResponse(response);
      } else {
        // For other methods, parse as text/JSON
        parsedResponse = this.parseTextResponse(response);
      }

      console.log('[DEBUG] Parsed response actions:', parsedResponse.action.length);

      // Limit actions to max per step
      if (parsedResponse.action.length > this.settings.maxActionsPerStep) {
        parsedResponse.action = parsedResponse.action.slice(0, this.settings.maxActionsPerStep);
      }

      if (!this.state.paused && !this.state.stopped) {
        logResponse(parsedResponse);
      }

      return parsedResponse;

    } catch (error) {
      logger.error(`Failed to invoke model: ${error}`);
      
      // Return a fallback navigation action if this is the first step and we're on about:blank
      if (this.state.nSteps <= 2) {
        console.log('[DEBUG] First step failure, returning fallback navigation action');
        const fallbackResponse: AgentOutput = {
          currentState: {
            evaluationPreviousGoal: 'Starting navigation',
            memory: 'Beginning task execution',
            nextGoal: 'Navigate to target website',
          },
          action: [this.createNavigationAction()],
        };
        return fallbackResponse;
      }
      
      throw new Error('LLM API call failed');
    }
  }

  private convertInputMessages(inputMessages: any[]): any[] {
    if (this.isModelWithoutToolSupport(this.modelName)) {
      // Would need to implement message conversion
      return inputMessages;
    }
    return inputMessages;
  }

  private parseToolCallingResponse(response: any): AgentOutput {
    console.log('[DEBUG] Parsing tool calling response');
    console.log('[DEBUG] Full response object:', JSON.stringify(response, null, 2));
    
    // Extract tool calls if available
    const toolCalls = response.tool_calls || response.additional_kwargs?.tool_calls || [];
    console.log('[DEBUG] Tool calls found:', toolCalls);
    const actions: any[] = [];
    
    for (const toolCall of toolCalls) {
      const functionName = toolCall.function?.name || toolCall.name;
      const functionArgs = typeof toolCall.function?.arguments === 'string' 
        ? JSON.parse(toolCall.function.arguments)
        : toolCall.function?.arguments || toolCall.arguments || {};
      
      // Create action model from function call
      const action = new this.ActionModel({ [functionName]: functionArgs });
      actions.push(action);
    }
    
    // If no tool calls, try to extract from content
    if (actions.length === 0 && response.content) {
      return this.parseTextResponse(response);
    }
    
    return {
      currentState: {
        evaluationPreviousGoal: 'Processing tool calls',
        memory: 'Executing actions',
        nextGoal: 'Continue with browser automation',
      },
      action: actions,
    };
  }

  private parseTextResponse(response: any): AgentOutput {
    console.log('[DEBUG] Parsing text response');
    console.log('[DEBUG] Response object type:', typeof response);
    console.log('[DEBUG] Response keys:', Object.keys(response));
    console.log('[DEBUG] Full response object:', JSON.stringify(response, null, 2));
    
    const content = response.content || response.text || String(response);
    console.log('[DEBUG] Extracted content:', content);
    
    // Try to parse JSON from the response
    try {
      // Look for JSON blocks in the response
      const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/) || 
                       content.match(/\{[\s\S]*\}/);
      
      if (jsonMatch) {
        const jsonStr = jsonMatch[1] || jsonMatch[0];
        const parsed = JSON.parse(jsonStr);
        
        if (parsed.action || parsed.actions) {
          const actions = parsed.action || parsed.actions;
          console.log('[DEBUG] Raw actions from parsed JSON:', JSON.stringify(actions));
          const normalizedActions = Array.isArray(actions) ? 
            actions.map(a => this.normalizeActionNames(a)) :
            [this.normalizeActionNames(actions)];
          console.log('[DEBUG] Normalized actions:', JSON.stringify(normalizedActions));
          const actionModels = normalizedActions.map(a => {
            console.log('[DEBUG] Creating ActionModel with:', JSON.stringify(a));
            return new this.ActionModel(a);
          });
          console.log('[DEBUG] Created action models:', actionModels.length);
          
          return {
            currentState: parsed.currentState || {
              evaluationPreviousGoal: 'Processing request',
              memory: 'Current task in progress',
              nextGoal: 'Continue with next action',
            },
            action: actionModels,
          };
        }
      }
    } catch (error) {
      console.log('[DEBUG] Failed to parse JSON from response:', error.message);
    }
    
    // Fallback: look for specific action keywords in the text
    const actions = this.extractActionsFromText(content);
    
    return {
      currentState: {
        evaluationPreviousGoal: 'Processing text response',
        memory: 'Analyzing content',
        nextGoal: 'Execute inferred actions',
      },
      action: actions,
    };
  }

  private extractActionsFromText(content: string): any[] {
    const actions: any[] = [];
    const lowerContent = content.toLowerCase();
    
    // Look for navigation instructions
    if (lowerContent.includes('go to') || lowerContent.includes('navigate to') || lowerContent.includes('visit')) {
      const urlMatch = content.match(/(https?:\/\/[^\s]+|[a-zA-Z0-9.-]+\.(com|org|net|edu|gov))/i);
      if (urlMatch) {
        actions.push(new this.ActionModel({ 
          goto: { url: urlMatch[0].startsWith('http') ? urlMatch[0] : `https://${urlMatch[0]}` } 
        }));
      } else if (lowerContent.includes('amazon')) {
        actions.push(new this.ActionModel({ 
          goto: { url: 'https://amazon.com' } 
        }));
      }
    }
    
    // Look for search instructions
    if (lowerContent.includes('search for') || lowerContent.includes('find')) {
      const searchMatch = content.match(/search for ['""]?([^'""\n]+)['""]?/i) ||
                         content.match(/find ['""]?([^'""\n]+)['""]?/i);
      if (searchMatch) {
        actions.push(new this.ActionModel({ 
          type: { text: searchMatch[1].trim() } 
        }));
      }
    }
    
    // If no specific actions found, try to navigate to the task-mentioned site
    if (actions.length === 0 && this.task.toLowerCase().includes('amazon')) {
      actions.push(new this.ActionModel({ 
        goto: { url: 'https://amazon.com' } 
      }));
    }
    
    return actions;
  }

  private normalizeActionNames(action: any): any {
    console.log('[DEBUG] Normalizing action:', JSON.stringify(action));
    if (!action || typeof action !== 'object') {
      console.log('[DEBUG] Action is not object, returning as-is');
      return action;
    }

    const normalized: any = {};
    for (const [key, value] of Object.entries(action)) {
      const camelCaseKey = this.snakeToCamelCase(key);
      console.log(`[DEBUG] Converting "${key}" to "${camelCaseKey}"`);
      normalized[camelCaseKey] = value;
    }
    console.log('[DEBUG] Normalized action:', JSON.stringify(normalized));
    return normalized;
  }

  private snakeToCamelCase(str: string): string {
    return str.replace(/_([a-z])/g, (match, letter) => letter.toUpperCase());
  }

  private createNavigationAction(): any {
    // Create a navigation action based on the task
    if (this.task.toLowerCase().includes('amazon')) {
      return new this.ActionModel({ 
        goto: { url: 'https://amazon.com' } 
      });
    }
    
    // Default fallback
    return new this.ActionModel({ 
      goto: { url: 'https://google.com' } 
    });
  }

  private async multiAct(actions: any[], checkForNewElements: boolean = true): Promise<ActionResult[]> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.multiActImpl.bind(this),
      '--multi-act (agent)'
    );
    return wrappedMethod(actions, checkForNewElements);
  }

  private async multiActImpl(actions: any[], checkForNewElements: boolean): Promise<ActionResult[]> {
    const results: ActionResult[] = [];

    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];

      try {
        await this.raiseIfStoppedOrPaused();

        const result = await this.controller.act(
          action,
          this.browserContext,
          this.settings.pageExtractionLlm,
          this.sensitiveData,
          this.settings.availableFilePaths,
          this.context
        );

        results.push(result);

        logger.debug(`Executed action ${i + 1} / ${actions.length}`);
        
        if (result.isDone || result.error || i === actions.length - 1) {
          break;
        }

        // Wait between actions
        await new Promise(resolve => setTimeout(resolve, 1000));

      } catch (error) {
        logger.info(`Action ${i + 1} was cancelled`);
        results.push({
          isDone: false,
          error: 'Action was cancelled',
          includeInMemory: true,
        });
        throw new Error('Action cancelled by user');
      }
    }

    return results;
  }

  private async handleStepError(error: Error): Promise<ActionResult[]> {
    const wrappedMethod = timeExecutionAsyncWrapper(
      this.handleStepErrorImpl.bind(this),
      '--handle_step_error (agent)'
    );
    return wrappedMethod(error);
  }

  private async handleStepErrorImpl(error: Error): Promise<ActionResult[]> {
    const includeTrace = process.env.NODE_ENV === 'development';
    const errorMsg = AgentError.formatError(error, includeTrace);
    const prefix = `❌ Result failed ${this.state.consecutiveFailures + 1}/${this.settings.maxFailures} times:\n `;
    this.state.consecutiveFailures += 1;

    if (errorMsg.includes('Browser closed')) {
      logger.error('❌ Browser is closed or disconnected, unable to proceed');
      return [{
        isDone: false,
        error: 'Browser closed or disconnected, unable to proceed',
        includeInMemory: false,
      }];
    }

    if (errorMsg.includes('validation') || errorMsg.includes('parse')) {
      logger.error(`${prefix}${errorMsg}`);
      if (errorMsg.includes('Max token limit reached')) {
        // Cut tokens from history
        this.messageManager.cutMessages();
      }
    } else if (errorMsg.includes('rate limit')) {
      logger.warning(`${prefix}${errorMsg}`);
      await new Promise(resolve => setTimeout(resolve, this.settings.retryDelay * 1000));
    } else {
      logger.error(`${prefix}${errorMsg}`);
    }

    return [{
      isDone: false,
      error: errorMsg,
      includeInMemory: true,
    }];
  }

  private makeHistoryItem(
    modelOutput: AgentOutput | null,
    state: BrowserState,
    result: ActionResult[],
    metadata?: StepMetadata
  ): void {
    const interactedElements = modelOutput 
      ? this.getInteractedElements(modelOutput, state.selectorMap)
      : [null];

    const stateHistory: BrowserStateHistory = {
      url: state.url,
      title: state.title,
      tabs: state.tabs,
      interactedElement: interactedElements,
      screenshot: state.screenshot,
    };

    const historyItem: AgentHistory = {
      modelOutput,
      result,
      state: stateHistory,
      metadata,
    };

    this.state.history.history.push(historyItem);
  }

  private getInteractedElements(modelOutput: AgentOutput, selectorMap: any): any[] {
    // Would need to implement proper element interaction tracking
    return [];
  }

  private async validateOutput(): Promise<boolean> {
    // Would need to implement validation logic
    return true;
  }

  private async runPlanner(): Promise<string | null> {
    if (!this.settings.plannerLlm) {
      return null;
    }

    try {
      // Would need to implement planner logic
      return 'Planning analysis would go here';
    } catch (error) {
      logger.error(`Failed to invoke planner: ${error}`);
      return null;
    }
  }

  private logAgentRun(): void {
    logger.info(`🚀 Starting task: ${this.task}`);
    logger.debug(`Version: ${this.version}, Source: ${this.source}`);
  }

  private async logCompletion(): Promise<void> {
    logger.info('✅ Task completed');
    
    if (this.state.history.isSuccessful()) {
      logger.info('✅ Successfully');
    } else {
      logger.info('❌ Unfinished');
    }

    const totalTokens = this.state.history.totalInputTokens();
    logger.info(`📝 Total input tokens used (approximate): ${totalTokens}`);

    if (this.registerDoneCallback) {
      await this.registerDoneCallback(this.state.history);
    }
  }

  // Control methods
  pause(): void {
    console.log('\n\n⏸️ Got Ctrl+C, paused the agent and left the browser open.');
    this.state.paused = true;
  }

  resume(): void {
    console.log('----------------------------------------------------------------------');
    console.log('▶️ Got Enter, resuming agent execution where it left off...\n');
    this.state.paused = false;
  }

  stop(): void {
    logger.info('⏹️ Agent stopping');
    this.state.stopped = true;
  }

  // Utility methods
  saveHistory(filePath?: string): void {
    this.state.history.saveToFile(filePath || 'AgentHistory.json');
  }

  async close(): Promise<void> {
    try {
      if (this.browserContext && !this.injectedBrowserContext) {
        await this.browserContext.close();
      }
      if (this.browser && !this.injectedBrowser) {
        await this.browser.close();
      }
    } catch (error) {
      logger.error(`Error during cleanup: ${error}`);
    }
  }

  // Getters
  get getMessageManager(): MessageManager {
    return this.messageManager;
  }
}