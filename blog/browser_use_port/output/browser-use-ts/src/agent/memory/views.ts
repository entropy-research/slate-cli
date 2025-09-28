import { z } from 'zod';
import { BaseChatModel } from '../views';

// Zod schemas for validation
export const MemoryConfigSchema = z.object({
  // Memory settings
  agentId: z.string().min(1).default('browser_use_agent'),
  memoryInterval: z.number().int().min(2).max(99).default(10),

  // Embedder settings
  embedderProvider: z.enum(['openai', 'gemini', 'ollama', 'huggingface']).default('huggingface'),
  embedderModel: z.string().min(2).default('all-MiniLM-L6-v2'),
  embedderDims: z.number().int().min(11).max(9999).default(384),

  // LLM settings
  llmProvider: z.enum(['langchain']).default('langchain'),
  llmInstance: z.any().optional(), // BaseChatModel

  // Vector store settings
  vectorStoreProvider: z.enum(['faiss']).default('faiss'),
  vectorStoreBasePath: z.string().default('/tmp/mem0'),
});

// TypeScript types
export type MemoryConfig = z.infer<typeof MemoryConfigSchema>;

// Implementation class
export class MemoryConfigImpl implements MemoryConfig {
  agentId: string;
  memoryInterval: number;
  embedderProvider: 'openai' | 'gemini' | 'ollama' | 'huggingface';
  embedderModel: string;
  embedderDims: number;
  llmProvider: 'langchain';
  llmInstance?: BaseChatModel;
  vectorStoreProvider: 'faiss';
  vectorStoreBasePath: string;

  constructor(data: Partial<MemoryConfig> = {}) {
    const validated = MemoryConfigSchema.parse(data);
    
    this.agentId = validated.agentId;
    this.memoryInterval = validated.memoryInterval;
    this.embedderProvider = validated.embedderProvider;
    this.embedderModel = validated.embedderModel;
    this.embedderDims = validated.embedderDims;
    this.llmProvider = validated.llmProvider;
    this.llmInstance = validated.llmInstance;
    this.vectorStoreProvider = validated.vectorStoreProvider;
    this.vectorStoreBasePath = validated.vectorStoreBasePath;
  }

  get vectorStorePath(): string {
    return `${this.vectorStoreBasePath}_${this.embedderDims}_${this.vectorStoreProvider}`;
  }

  get embedderConfigDict(): Record<string, any> {
    return {
      provider: this.embedderProvider,
      config: {
        model: this.embedderModel,
        embedding_dims: this.embedderDims,
      },
    };
  }

  get llmConfigDict(): Record<string, any> {
    return {
      provider: this.llmProvider,
      config: {
        model: this.llmInstance,
      },
    };
  }

  get vectorStoreConfigDict(): Record<string, any> {
    return {
      provider: this.vectorStoreProvider,
      config: {
        embedding_model_dims: this.embedderDims,
        path: this.vectorStorePath,
      },
    };
  }

  get fullConfigDict(): Record<string, Record<string, any>> {
    return {
      embedder: this.embedderConfigDict,
      llm: this.llmConfigDict,
      vector_store: this.vectorStoreConfigDict,
    };
  }

  static create(config?: Partial<MemoryConfig>): MemoryConfigImpl {
    return new MemoryConfigImpl(config);
  }
}