import { z } from 'zod';
import { ChatMessage, SystemMessage, HumanMessage, AssistantMessage } from '../prompts';
import { AgentOutput } from '../views';

// Base message interface (compatible with various LLM libraries)
export interface BaseMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | Array<{
    type: 'text' | 'image_url';
    text?: string;
    image_url?: {
      url: string;
      detail?: string;
    };
  }>;
  tool_calls?: Array<{
    name: string;
    args: Record<string, any>;
    id: string;
    type: 'tool_call';
  }>;
  tool_call_id?: string;
}

// Message metadata schema
export const MessageMetadataSchema = z.object({
  tokens: z.number().default(0),
  messageType: z.string().optional(),
});

export const ManagedMessageSchema = z.object({
  message: z.any(), // BaseMessage - would need proper schema
  metadata: MessageMetadataSchema.default(() => ({ tokens: 0 })),
});

export const MessageHistorySchema = z.object({
  messages: z.array(ManagedMessageSchema).default([]),
  currentTokens: z.number().default(0),
});

export const MessageManagerStateSchema = z.object({
  history: MessageHistorySchema.default(() => ({ messages: [], currentTokens: 0 })),
  toolId: z.number().default(1),
});

// TypeScript types
export type MessageMetadata = z.infer<typeof MessageMetadataSchema>;
export type ManagedMessage = z.infer<typeof ManagedMessageSchema>;
export type MessageHistory = z.infer<typeof MessageHistorySchema>;
export type MessageManagerState = z.infer<typeof MessageManagerStateSchema>;

// Implementation classes
export class MessageMetadataImpl implements MessageMetadata {
  tokens: number;
  messageType?: string;

  constructor(data: Partial<MessageMetadata> = {}) {
    this.tokens = data.tokens ?? 0;
    this.messageType = data.messageType;
  }
}

export class ManagedMessageImpl implements ManagedMessage {
  message: BaseMessage;
  metadata: MessageMetadata;

  constructor(message: BaseMessage, metadata: MessageMetadata = new MessageMetadataImpl()) {
    this.message = message;
    this.metadata = metadata;
  }

  toJSON(): Record<string, any> {
    return {
      message: this.serializeMessage(this.message),
      metadata: this.metadata,
    };
  }

  private serializeMessage(message: BaseMessage): Record<string, any> {
    // Custom serialization for message - in a real implementation,
    // this would need to handle proper serialization/deserialization
    return {
      role: message.role,
      content: message.content,
      tool_calls: message.tool_calls,
      tool_call_id: message.tool_call_id,
    };
  }

  static fromJSON(data: any): ManagedMessageImpl {
    // Custom deserialization - would need proper implementation
    const message: BaseMessage = {
      role: data.message.role,
      content: data.message.content,
      tool_calls: data.message.tool_calls,
      tool_call_id: data.message.tool_call_id,
    };
    
    return new ManagedMessageImpl(message, data.metadata);
  }
}

export class MessageHistoryImpl implements MessageHistory {
  messages: ManagedMessage[];
  currentTokens: number;

  constructor(data: Partial<MessageHistory> = {}) {
    this.messages = data.messages ?? [];
    this.currentTokens = data.currentTokens ?? 0;
  }

  addMessage(message: BaseMessage, metadata: MessageMetadata, position?: number): void {
    const managedMessage = new ManagedMessageImpl(message, metadata);
    
    if (position === undefined) {
      this.messages.push(managedMessage);
    } else {
      this.messages.splice(position, 0, managedMessage);
    }
    
    this.currentTokens += metadata.tokens;
  }

  addModelOutput(output: AgentOutput): void {
    const toolCalls = [
      {
        name: 'AgentOutput',
        args: this.serializeAgentOutput(output),
        id: '1',
        type: 'tool_call' as const,
      },
    ];

    const aiMessage: BaseMessage = {
      role: 'assistant',
      content: '',
      tool_calls: toolCalls,
    };

    this.addMessage(aiMessage, new MessageMetadataImpl({ tokens: 100 })); // Estimate tokens

    // Empty tool response
    const toolMessage: BaseMessage = {
      role: 'tool',
      content: '',
      tool_call_id: '1',
    };
    
    this.addMessage(toolMessage, new MessageMetadataImpl({ tokens: 10 }));
  }

  private serializeAgentOutput(output: AgentOutput): Record<string, any> {
    // Convert AgentOutput to serializable format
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

  getMessages(): BaseMessage[] {
    return this.messages.map(m => m.message);
  }

  getTotalTokens(): number {
    return this.currentTokens;
  }

  removeOldestMessage(): void {
    for (let i = 0; i < this.messages.length; i++) {
      const msg = this.messages[i];
      if (msg.message.role !== 'system') {
        this.currentTokens -= msg.metadata.tokens;
        this.messages.splice(i, 1);
        break;
      }
    }
  }

  removeLastStateMessage(): void {
    if (this.messages.length > 2) {
      const lastMessage = this.messages[this.messages.length - 1];
      if (lastMessage.message.role === 'user') {
        this.currentTokens -= lastMessage.metadata.tokens;
        this.messages.pop();
      }
    }
  }
}

export class MessageManagerStateImpl implements MessageManagerState {
  history: MessageHistory;
  toolId: number;

  constructor(data: Partial<MessageManagerState> = {}) {
    this.history = data.history ?? new MessageHistoryImpl();
    this.toolId = data.toolId ?? 1;
  }

  toJSON(): Record<string, any> {
    return {
      history: {
        messages: this.history.messages.map(m => {
          if (m instanceof ManagedMessageImpl) {
            return m.toJSON();
          }
          return m;
        }),
        currentTokens: this.history.currentTokens,
      },
      toolId: this.toolId,
    };
  }

  static fromJSON(data: any): MessageManagerStateImpl {
    const history = new MessageHistoryImpl({
      messages: data.history.messages.map((m: any) => ManagedMessageImpl.fromJSON(m)),
      currentTokens: data.history.currentTokens,
    });

    return new MessageManagerStateImpl({
      history,
      toolId: data.toolId,
    });
  }
}