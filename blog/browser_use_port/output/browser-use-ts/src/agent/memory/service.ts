import { timeExecutionSyncWrapper } from '../../utils';
import { BaseChatModel } from '../views';
import { MessageManager } from '../message-manager/service';
import { ManagedMessage, MessageMetadata, MessageMetadataImpl } from '../message-manager/views';
import { MemoryConfig, MemoryConfigImpl } from './views';
import { BaseMessage, HumanMessage } from '../prompts';

// Logger interface
interface Logger {
  info(message: string): void;
  warning(message: string): void;
  error(message: string): void;
}

const logger: Logger = {
  info: (message: string) => console.info(message),
  warning: (message: string) => console.warn(message),
  error: (message: string) => console.error(message),
};

// Interface for Mem0 library (would need actual implementation)
interface Mem0Memory {
  add(params: {
    messages: any[];
    agent_id: string;
    memory_type: string;
    metadata: Record<string, any>;
  }): Promise<{
    results: Array<{
      memory: string;
    }>;
  }>;
}

// Mock implementation for Mem0 (would need actual library integration)
class MockMem0Memory implements Mem0Memory {
  static fromConfig(configDict: Record<string, any>): Mem0Memory {
    console.log('Mock Mem0 initialized with config:', configDict);
    return new MockMem0Memory();
  }

  async add(params: {
    messages: any[];
    agent_id: string;
    memory_type: string;
    metadata: Record<string, any>;
  }): Promise<{ results: Array<{ memory: string }> }> {
    // Mock implementation - would need actual Mem0 integration
    const summary = this.createMockSummary(params.messages);
    return {
      results: [{ memory: summary }],
    };
  }

  private createMockSummary(messages: any[]): string {
    // Basic summarization logic for demo purposes
    const textMessages = messages
      .filter(m => m.content && typeof m.content === 'string')
      .slice(-5); // Take last 5 messages
    
    if (textMessages.length === 0) {
      return 'No significant activity to summarize.';
    }

    return `Summary of recent activity: Processed ${textMessages.length} messages including user interactions and system responses. Agent continued task execution with various browser actions.`;
  }
}

export class Memory {
  private messageManager: MessageManager;
  private llm: BaseChatModel;
  private config: MemoryConfigImpl;
  private mem0: Mem0Memory;

  constructor(
    messageManager: MessageManager,
    llm: BaseChatModel,
    config?: MemoryConfig
  ) {
    this.messageManager = messageManager;
    this.llm = llm;

    // Initialize configuration with defaults based on the LLM if not provided
    if (!config) {
      const defaultConfig = {
        llmInstance: llm,
        agentId: `agent_${this.generateId()}`,
      };

      // Set appropriate embedder based on LLM type (if we can determine it)
      const llmClassName = llm.constructor.name;
      
      switch (llmClassName) {
        case 'ChatOpenAI':
          defaultConfig.embedderProvider = 'openai' as const;
          defaultConfig.embedderModel = 'text-embedding-3-small';
          defaultConfig.embedderDims = 1536;
          break;
        case 'ChatGoogleGenerativeAI':
          defaultConfig.embedderProvider = 'gemini' as const;
          defaultConfig.embedderModel = 'models/text-embedding-004';
          defaultConfig.embedderDims = 768;
          break;
        case 'ChatOllama':
          defaultConfig.embedderProvider = 'ollama' as const;
          defaultConfig.embedderModel = 'nomic-embed-text';
          defaultConfig.embedderDims = 512;
          break;
        default:
          // Use default huggingface settings
          break;
      }

      this.config = new MemoryConfigImpl(defaultConfig);
    } else {
      this.config = new MemoryConfigImpl({ ...config, llmInstance: llm });
    }

    // Check environment variables for telemetry
    const telemetry = process.env.ANONYMIZED_TELEMETRY || 'true';
    if (telemetry.toLowerCase().startsWith('f') || telemetry.toLowerCase().startsWith('n') || telemetry === '0') {
      process.env.MEM0_TELEMETRY = 'False';
    }

    // Initialize Mem0 (mock implementation)
    this.initializeMem0();
  }

  private generateId(): string {
    return Math.random().toString(36).substring(2, 15);
  }

  private initializeMem0(): void {
    try {
      // In a real implementation, this would import and initialize the actual Mem0 library
      // For now, we use a mock implementation
      this.mem0 = MockMem0Memory.fromConfig(this.config.fullConfigDict);
      
      logger.info('Memory system initialized with mock Mem0');
    } catch (error) {
      logger.error(`Failed to initialize memory system: ${error}`);
      throw new Error(`Memory initialization failed. In production, ensure mem0 library is installed with: npm install mem0`);
    }
  }

  createProceduralMemory(currentStep: number): void {
    const wrappedMethod = timeExecutionSyncWrapper(
      this.createProceduralMemoryImpl.bind(this),
      '--create_procedural_memory'
    );
    wrappedMethod(currentStep);
  }

  private async createProceduralMemoryImpl(currentStep: number): Promise<void> {
    logger.info(`Creating procedural memory at step ${currentStep}`);

    // Get all messages
    const allMessages = this.messageManager.state.history.messages;

    // Separate messages into those to keep as-is and those to process for memory
    const newMessages: ManagedMessage[] = [];
    const messagesToProcess: ManagedMessage[] = [];

    for (const msg of allMessages) {
      if (msg.metadata.messageType === 'init' || msg.metadata.messageType === 'memory') {
        // Keep system and memory messages as they are
        newMessages.push(msg);
      } else {
        if (msg.message.content && msg.message.content.length > 0) {
          messagesToProcess.push(msg);
        }
      }
    }

    // Need at least 2 messages to create a meaningful summary
    if (messagesToProcess.length <= 1) {
      logger.info('Not enough non-memory messages to summarize');
      return;
    }

    // Create a procedural memory
    const memoryContent = await this.create(
      messagesToProcess.map(m => m.message),
      currentStep
    );

    if (!memoryContent) {
      logger.warning('Failed to create procedural memory');
      return;
    }

    // Replace the processed messages with the consolidated memory
    const memoryMessage: HumanMessage = {
      role: 'user',
      content: memoryContent,
    };

    const memoryTokens = this.messageManager.countTokens(memoryMessage);
    const memoryMetadata = new MessageMetadataImpl({
      tokens: memoryTokens,
      messageType: 'memory',
    });

    // Calculate the total tokens being removed
    const removedTokens = messagesToProcess.reduce((sum, m) => sum + m.metadata.tokens, 0);

    // Add the memory message
    newMessages.push({
      message: memoryMessage,
      metadata: memoryMetadata,
    });

    // Update the history
    this.messageManager.state.history.messages = newMessages;
    this.messageManager.state.history.currentTokens -= removedTokens;
    this.messageManager.state.history.currentTokens += memoryTokens;

    logger.info(`Messages consolidated: ${messagesToProcess.length} messages converted to procedural memory`);
  }

  private async create(messages: BaseMessage[], currentStep: number): Promise<string | null> {
    try {
      // Convert messages to OpenAI format (simplified)
      const parsedMessages = this.convertToOpenAIMessages(messages);

      const results = await this.mem0.add({
        messages: parsedMessages,
        agent_id: this.config.agentId,
        memory_type: 'procedural_memory',
        metadata: { step: currentStep },
      });

      if (results.results && results.results.length > 0) {
        return results.results[0].memory;
      }

      return null;
    } catch (error) {
      logger.error(`Error creating procedural memory: ${error}`);
      return null;
    }
  }

  private convertToOpenAIMessages(messages: BaseMessage[]): any[] {
    // Convert BaseMessage format to OpenAI format
    return messages.map(message => ({
      role: message.role,
      content: this.extractContent(message.content),
    }));
  }

  private extractContent(content: string | any[]): string {
    if (typeof content === 'string') {
      return content;
    }

    if (Array.isArray(content)) {
      // Extract text from content array (ignore images for memory)
      return content
        .filter(item => typeof item === 'object' && item !== null && 'text' in item)
        .map(item => item.text)
        .join(' ');
    }

    return '';
  }

  // Utility methods
  shouldCreateMemory(currentStep: number): boolean {
    return currentStep > 0 && currentStep % this.config.memoryInterval === 0;
  }

  getConfig(): MemoryConfigImpl {
    return this.config;
  }

  getMemoryStats(): {
    agentId: string;
    memoryInterval: number;
    currentMessageCount: number;
    currentTokenCount: number;
  } {
    return {
      agentId: this.config.agentId,
      memoryInterval: this.config.memoryInterval,
      currentMessageCount: this.messageManager.state.history.messages.length,
      currentTokenCount: this.messageManager.state.history.currentTokens,
    };
  }
}