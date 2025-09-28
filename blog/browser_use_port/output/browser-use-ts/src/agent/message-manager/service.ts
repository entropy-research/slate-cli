import { timeExecutionSyncWrapper } from '../../utils';
import { AgentMessagePrompt, SystemMessage, HumanMessage, AssistantMessage } from '../prompts';
import { ActionResult, AgentOutput, AgentStepInfo } from '../views';
import { BrowserState } from '../../browser/views';
import { 
  BaseMessage, 
  MessageMetadata, 
  MessageMetadataImpl, 
  MessageManagerState, 
  MessageManagerStateImpl,
  MessageHistoryImpl 
} from './views';

// Logger interface
interface Logger {
  debug(message: string): void;
  error(message: string): void;
  warning(message: string): void;
}

const logger: Logger = {
  debug: (message: string) => console.debug(message),
  error: (message: string) => console.error(message),
  warning: (message: string) => console.warn(message),
};

export interface MessageManagerSettings {
  maxInputTokens: number;
  estimatedCharactersPerToken: number;
  imageTokens: number;
  includeAttributes: string[];
  messageContext?: string;
  sensitiveData?: Record<string, string>;
  availableFilePaths?: string[];
}

export class MessageManager {
  private task: string;
  private settings: MessageManagerSettings;
  public state: MessageManagerState;
  private systemPrompt: SystemMessage;

  constructor(
    task: string,
    systemMessage: SystemMessage,
    settings: MessageManagerSettings = {
      maxInputTokens: 128000,
      estimatedCharactersPerToken: 3,
      imageTokens: 800,
      includeAttributes: [],
    },
    state?: MessageManagerState
  ) {
    this.task = task;
    this.settings = settings;
    
    // Always create a fresh MessageManagerState with proper message history
    this.state = new MessageManagerStateImpl({
      history: new MessageHistoryImpl(),
      toolId: state?.toolId ?? 1
    });
    
    this.systemPrompt = systemMessage;

    // Always initialize messages for new MessageManager
    this.initMessages();
  }

  private initMessages(): void {
    // Add system message
    this.addMessageWithTokens(this.systemPrompt, undefined, 'init');

    // Add context message if provided
    if (this.settings.messageContext) {
      const contextMessage: HumanMessage = {
        role: 'user',
        content: 'Context for the task' + this.settings.messageContext,
      };
      this.addMessageWithTokens(contextMessage, undefined, 'init');
    }

    // Add task message
    const taskMessage: HumanMessage = {
      role: 'user',
      content: `Your ultimate task is: """${this.task}""". If you achieved your ultimate task, stop everything and use the done action in the next step to complete the task. If not, continue as usual.`,
    };
    this.addMessageWithTokens(taskMessage, undefined, 'init');

    // Add sensitive data info if provided
    if (this.settings.sensitiveData) {
      const info = `Here are placeholders for sensitive data: ${Object.keys(this.settings.sensitiveData).join(', ')}`;
      const infoWithUsage = info + 'To use them, write <secret>the placeholder name</secret>';
      const infoMessage: HumanMessage = {
        role: 'user',
        content: infoWithUsage,
      };
      this.addMessageWithTokens(infoMessage, undefined, 'init');
    }

    // Add example output
    const placeholderMessage: HumanMessage = {
      role: 'user',
      content: 'Example output:',
    };
    this.addMessageWithTokens(placeholderMessage, undefined, 'init');

    const exampleToolCall: AssistantMessage = {
      role: 'assistant',
      content: '',
      tool_calls: [
        {
          name: 'AgentOutput',
          args: {
            current_state: {
              evaluation_previous_goal: `
                Success - I successfully clicked on the 'Apple' link from the Google Search results page, 
                which directed me to the 'Apple' company homepage. This is a good start toward finding 
                the best place to buy a new iPhone as the Apple website often list iPhones for sale.
              `.trim(),
              memory: `
                I searched for 'iPhone retailers' on Google. From the Google Search results page, 
                I used the 'click_element_by_index' tool to click on element at index [45] labeled 'Best Buy' but calling 
                the tool did not direct me to a new page. I then used the 'click_element_by_index' tool to click 
                on element at index [82] labeled 'Apple' which redirected me to the 'Apple' company homepage. 
                Currently at step 3/15.
              `.trim(),
              next_goal: `
                Looking at reported structure of the current page, I can see the item '[127]<h3 iPhone/>' 
                in the content. I think this button will lead to more information and potentially prices 
                for iPhones. I'll click on the link at index [127] using the 'click_element_by_index' 
                tool and hope to see prices on the next page.
              `.trim(),
            },
            action: [{ click_element_by_index: { index: 127 } }],
          },
          id: this.state.toolId.toString(),
          type: 'tool_call',
        },
      ],
    };
    this.addMessageWithTokens(exampleToolCall, undefined, 'init');
    this.addToolMessage('Browser started', 'init');

    // Add task history marker
    const historyMarker: HumanMessage = {
      role: 'user',
      content: '[Your task history memory starts here]',
    };
    this.addMessageWithTokens(historyMarker);

    // Add file paths if provided
    if (this.settings.availableFilePaths) {
      const filepathsMsg: HumanMessage = {
        role: 'user',
        content: `Here are file paths you can use: ${this.settings.availableFilePaths.join(', ')}`,
      };
      this.addMessageWithTokens(filepathsMsg, undefined, 'init');
    }
  }

  addNewTask(newTask: string): void {
    const content = `Your new ultimate task is: """${newTask}""". Take the previous context into account and finish your new ultimate task. `;
    const msg: HumanMessage = {
      role: 'user',
      content,
    };
    this.addMessageWithTokens(msg);
    this.task = newTask;
  }

  addStateMessage(
    state: BrowserState,
    result?: ActionResult[],
    stepInfo?: AgentStepInfo,
    useVision: boolean = true
  ): void {
    const wrappedMethod = timeExecutionSyncWrapper(
      this.addStateMessageImpl.bind(this),
      '--add_state_message'
    );
    wrappedMethod(state, result, stepInfo, useVision);
  }

  private addStateMessageImpl(
    state: BrowserState,
    result?: ActionResult[],
    stepInfo?: AgentStepInfo,
    useVision: boolean = true
  ): void {
    // Handle results that should be kept in memory
    if (result) {
      for (const r of result) {
        if (r.includeInMemory) {
          if (r.extractedContent) {
            const msg: HumanMessage = {
              role: 'user',
              content: 'Action result: ' + r.extractedContent,
            };
            this.addMessageWithTokens(msg);
          }
          if (r.error) {
            // Remove trailing newline and get last line
            const cleanError = r.error.endsWith('\n') ? r.error.slice(0, -1) : r.error;
            const lastLine = cleanError.split('\n').pop() || cleanError;
            const msg: HumanMessage = {
              role: 'user',
              content: 'Action error: ' + lastLine,
            };
            this.addMessageWithTokens(msg);
          }
          result = undefined; // Don't add to next message if already in history
        }
      }
    }

    // Add state message
    const stateMessage = new AgentMessagePrompt(
      state,
      result,
      this.settings.includeAttributes,
      stepInfo
    ).getUserMessage(useVision);

    this.addMessageWithTokens(stateMessage);
  }

  addModelOutput(modelOutput: AgentOutput): void {
    const toolCalls = [
      {
        name: 'AgentOutput',
        args: this.serializeAgentOutput(modelOutput),
        id: this.state.toolId.toString(),
        type: 'tool_call' as const,
      },
    ];

    const msg: AssistantMessage = {
      role: 'assistant',
      content: '',
      tool_calls: toolCalls,
    };

    this.addMessageWithTokens(msg);
    // Add empty tool response
    this.addToolMessage('');
  }

  private serializeAgentOutput(output: AgentOutput): Record<string, any> {
    return {
      current_state: output.currentState,
      action: output.action.map(action => {
        if (typeof action === 'object' && action !== null && 'getData' in action) {
          return (action as any).getData();
        }
        return action;
      }),
    };
  }

  addPlan(plan?: string, position?: number): void {
    if (plan) {
      const msg: AssistantMessage = {
        role: 'assistant',
        content: plan,
      };
      this.addMessageWithTokens(msg, position);
    }
  }

  getMessages(): BaseMessage[] {
    const wrappedMethod = timeExecutionSyncWrapper(
      this.getMessagesImpl.bind(this),
      '--get_messages'
    );
    return wrappedMethod();
  }

  private getMessagesImpl(): BaseMessage[] {
    const messages = this.state.history.getMessages();
    
    // Debug logging
    let totalInputTokens = 0;
    logger.debug(`Messages in history: ${this.state.history.messages.length}:`);
    
    for (const m of this.state.history.messages) {
      totalInputTokens += m.metadata.tokens;
      logger.debug(`${m.message.role} - Token count: ${m.metadata.tokens}`);
    }
    
    logger.debug(`Total input tokens: ${totalInputTokens}`);
    
    return messages;
  }

  private addMessageWithTokens(
    message: BaseMessage,
    position?: number,
    messageType?: string
  ): void {
    // Filter sensitive data
    if (this.settings.sensitiveData) {
      message = this.filterSensitiveData(message);
    }

    const tokenCount = this.countTokens(message);
    const metadata = new MessageMetadataImpl({
      tokens: tokenCount,
      messageType,
    });

    this.state.history.addMessage(message, metadata, position);
  }

  private filterSensitiveData(message: BaseMessage): BaseMessage {
    const wrappedMethod = timeExecutionSyncWrapper(
      this.filterSensitiveDataImpl.bind(this),
      '--filter_sensitive_data'
    );
    return wrappedMethod(message);
  }

  private filterSensitiveDataImpl(message: BaseMessage): BaseMessage {
    const replaceSensitive = (value: string): string => {
      if (!this.settings.sensitiveData) {
        return value;
      }
      
      for (const [key, val] of Object.entries(this.settings.sensitiveData)) {
        if (!val) continue;
        value = value.replace(new RegExp(val, 'g'), `<secret>${key}</secret>`);
      }
      
      return value;
    };

    if (typeof message.content === 'string') {
      message.content = replaceSensitive(message.content);
    } else if (Array.isArray(message.content)) {
      for (let i = 0; i < message.content.length; i++) {
        const item = message.content[i];
        if (typeof item === 'object' && item !== null && 'text' in item && typeof item.text === 'string') {
          item.text = replaceSensitive(item.text);
          message.content[i] = item;
        }
      }
    }

    return message;
  }

  private countTokens(message: BaseMessage): number {
    let tokens = 0;
    
    if (Array.isArray(message.content)) {
      for (const item of message.content) {
        if (typeof item === 'object' && item !== null) {
          if ('image_url' in item) {
            tokens += this.settings.imageTokens;
          } else if ('text' in item && typeof item.text === 'string') {
            tokens += this.countTextTokens(item.text);
          }
        }
      }
    } else {
      let content = message.content;
      if (message.tool_calls) {
        content += JSON.stringify(message.tool_calls);
      }
      tokens += this.countTextTokens(content);
    }
    
    return tokens;
  }

  private countTextTokens(text: string): number {
    // Rough estimate - in production, would use actual tokenizer
    return Math.ceil(text.length / this.settings.estimatedCharactersPerToken);
  }

  cutMessages(): void {
    const diff = this.state.history.currentTokens - this.settings.maxInputTokens;
    if (diff <= 0) {
      return;
    }

    const lastMessage = this.state.history.messages[this.state.history.messages.length - 1];

    // If message has image content, remove image first
    if (Array.isArray(lastMessage.message.content)) {
      let text = '';
      const contentArray = [...lastMessage.message.content];
      
      for (let i = contentArray.length - 1; i >= 0; i--) {
        const item = contentArray[i];
        if (typeof item === 'object' && item !== null && 'image_url' in item) {
          contentArray.splice(i, 1);
          lastMessage.metadata.tokens -= this.settings.imageTokens;
          this.state.history.currentTokens -= this.settings.imageTokens;
          logger.debug(
            `Removed image with ${this.settings.imageTokens} tokens - total tokens now: ${this.state.history.currentTokens}/${this.settings.maxInputTokens}`
          );
        } else if (typeof item === 'object' && item !== null && 'text' in item) {
          text += item.text;
        }
      }
      
      lastMessage.message.content = text;
    }

    const newDiff = this.state.history.currentTokens - this.settings.maxInputTokens;
    if (newDiff <= 0) {
      return;
    }

    // Remove text content proportionally
    const proportionToRemove = newDiff / lastMessage.metadata.tokens;
    if (proportionToRemove > 0.99) {
      throw new Error(
        `Max token limit reached - history is too long - reduce the system prompt or task. proportion_to_remove: ${proportionToRemove}`
      );
    }

    logger.debug(
      `Removing ${(proportionToRemove * 100).toFixed(2)}% of the last message (${(proportionToRemove * lastMessage.metadata.tokens).toFixed(2)} / ${lastMessage.metadata.tokens.toFixed(2)} tokens)`
    );

    const content = typeof lastMessage.message.content === 'string' ? lastMessage.message.content : '';
    const charactersToRemove = Math.floor(content.length * proportionToRemove);
    const newContent = content.slice(0, -charactersToRemove);

    // Remove old message and add new truncated one
    this.state.history.removeLastStateMessage();

    const newMessage: HumanMessage = {
      role: 'user',
      content: newContent,
    };
    this.addMessageWithTokens(newMessage);

    const lastMsg = this.state.history.messages[this.state.history.messages.length - 1];
    logger.debug(
      `Added message with ${lastMsg.metadata.tokens} tokens - total tokens now: ${this.state.history.currentTokens}/${this.settings.maxInputTokens} - total messages: ${this.state.history.messages.length}`
    );
  }

  addToolMessage(content: string, messageType?: string): void {
    const msg: BaseMessage = {
      role: 'tool',
      content,
      tool_call_id: this.state.toolId.toString(),
    };
    
    this.state.toolId++;
    this.addMessageWithTokens(msg, undefined, messageType);
  }

  private removeLastStateMessage(): void {
    this.state.history.removeLastStateMessage();
  }
}