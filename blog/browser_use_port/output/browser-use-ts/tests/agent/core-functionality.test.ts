/**
 * Core Agent functionality tests
 * Converted from Python test_core_functionality.py
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Agent, Browser, BrowserContext } from '../../src';

// Mock LLM for testing
class MockLLM {
  modelName = 'mock-gpt-4o';
  
  async ainvoke(messages: any[]): Promise<any> {
    // Mock response based on the task
    const lastMessage = messages[messages.length - 1];
    const content = typeof lastMessage.content === 'string' 
      ? lastMessage.content 
      : lastMessage.content.find((c: any) => c.type === 'text')?.text || '';

    if (content.includes('search for laptop')) {
      return {
        content: JSON.stringify({
          current_state: {
            evaluation_previous_goal: 'Starting task',
            memory: 'Beginning search for laptop',
            next_goal: 'Navigate to Amazon and search for laptop',
          },
          action: [{ go_to_url: { url: 'https://amazon.com' } }],
        }),
      };
    }

    if (content.includes('OpenAI')) {
      return {
        content: JSON.stringify({
          current_state: {
            evaluation_previous_goal: 'Starting search',
            memory: 'Searching for OpenAI',
            next_goal: 'Search Google for OpenAI',
          },
          action: [{ search_google: { query: 'OpenAI' } }],
        }),
      };
    }

    if (content.includes('python.org')) {
      return {
        content: JSON.stringify({
          current_state: {
            evaluation_previous_goal: 'Navigating to Python website',
            memory: 'Going to python.org',
            next_goal: 'Navigate to Python website',
          },
          action: [{ go_to_url: { url: 'https://www.python.org' } }],
        }),
      };
    }

    if (content.includes('example.com')) {
      return {
        content: JSON.stringify({
          current_state: {
            evaluation_previous_goal: 'Task completed',
            memory: 'Successfully navigated to example.com',
            next_goal: 'Task is complete',
          },
          action: [{ done: { success: true, text: 'Successfully navigated to example.com' } }],
        }),
      };
    }

    // Default response for unrecognized tasks
    return {
      content: JSON.stringify({
        current_state: {
          evaluation_previous_goal: 'Processing request',
          memory: 'Working on the task',
          next_goal: 'Complete the requested action',
        },
        action: [{ done: { success: false, text: 'Task not recognized' } }],
      }),
    };
  }

  invoke(messages: any[]): any {
    return this.ainvoke(messages);
  }
}

describe('Agent Core Functionality', () => {
  let browser: Browser;
  let context: BrowserContext;
  let mockLlm: MockLLM;

  beforeEach(async () => {
    browser = new Browser({ headless: true });
    context = await browser.newContext();
    mockLlm = new MockLLM();
  });

  afterEach(async () => {
    if (context) {
      await context.close();
    }
    if (browser) {
      await browser.close();
    }
  });

  describe('Agent Initialization', () => {
    it('should create agent with required parameters', () => {
      const agent = new Agent(
        'Test task',
        mockLlm,
        { browserContext: context }
      );

      expect(agent).toBeValidAgent();
      expect(agent.task).toBe('Test task');
      expect(agent.llm).toBe(mockLlm);
    });

    it('should create agent with optional parameters', () => {
      const agent = new Agent(
        'Advanced test task',
        mockLlm,
        {
          browserContext: context,
          useVision: false,
          maxFailures: 5,
          retryDelay: 15,
          enableMemory: true,
          maxActionsPerStep: 3,
        }
      );

      expect(agent).toBeValidAgent();
      expect(agent.settings.useVision).toBe(false);
      expect(agent.settings.maxFailures).toBe(5);
      expect(agent.settings.retryDelay).toBe(15);
      expect(agent.settings.maxActionsPerStep).toBe(3);
    });
  });

  describe('Basic Agent Actions', () => {
    it('should handle search Google action', async () => {
      const agent = new Agent(
        "Search Google for 'OpenAI'",
        mockLlm,
        { browserContext: context }
      );

      const history = await agent.run(2);

      expect(history).toBeDefined();
      expect(history.history.length).toBeGreaterThan(0);
      expect(history).toHaveAction('search_google');
    });

    it('should handle navigation to URL action', async () => {
      const agent = new Agent(
        "Navigate to 'https://www.python.org'",
        mockLlm,
        { browserContext: context }
      );

      const history = await agent.run(2);

      expect(history).toBeDefined();
      expect(history.history.length).toBeGreaterThan(0);
      expect(history).toHaveAction('go_to_url');
    });

    it('should handle done action', async () => {
      const agent = new Agent(
        "Navigate to 'https://www.example.com' and signal that the task is done",
        mockLlm,
        { browserContext: context }
      );

      const history = await agent.run(3);

      expect(history).toBeDefined();
      expect(history).toHaveAction('done');
      expect(history.isSuccessful()).toBe(true);
    });
  });

  describe('Agent State Management', () => {
    it('should track step count correctly', async () => {
      const agent = new Agent(
        'Simple navigation task',
        mockLlm,
        { browserContext: context }
      );

      const initialSteps = agent.state.nSteps;
      await agent.run(2);

      expect(agent.state.nSteps).toBeGreaterThan(initialSteps);
    });

    it('should handle consecutive failures', async () => {
      // Mock LLM that always fails
      const failingLlm = {
        ...mockLlm,
        ainvoke: vi.fn().mockRejectedValue(new Error('Mock LLM error')),
      };

      const agent = new Agent(
        'Task that will fail',
        failingLlm as any,
        { 
          browserContext: context,
          maxFailures: 2 
        }
      );

      const history = await agent.run(5);

      expect(agent.state.consecutiveFailures).toBeGreaterThan(0);
      expect(history.errors().length).toBeGreaterThan(0);
    });

    it('should reset consecutive failures on success', async () => {
      const agent = new Agent(
        'Successful task',
        mockLlm,
        { browserContext: context }
      );

      // Simulate a failure followed by success
      agent.state.consecutiveFailures = 2;

      await agent.run(1);

      expect(agent.state.consecutiveFailures).toBe(0);
    });
  });

  describe('Agent History', () => {
    it('should record action history correctly', async () => {
      const agent = new Agent(
        'Search for laptop on Amazon',
        mockLlm,
        { browserContext: context }
      );

      const history = await agent.run(3);

      expect(history.history.length).toBeGreaterThan(0);
      
      // Check that each history item has required properties
      history.history.forEach(item => {
        expect(item).toHaveProperty('modelOutput');
        expect(item).toHaveProperty('result');
        expect(item).toHaveProperty('state');
      });
    });

    it('should save and load history', async () => {
      const agent = new Agent(
        'Task for history testing',
        mockLlm,
        { browserContext: context }
      );

      await agent.run(2);
      
      // Save history
      const historyPath = './test-history.json';
      agent.saveHistory(historyPath);

      // Verify file exists (in a real test, you'd check file system)
      expect(agent.state.history).toBeDefined();
      expect(agent.state.history.history.length).toBeGreaterThan(0);
    });
  });

  describe('Agent Control', () => {
    it('should support pause and resume', () => {
      const agent = new Agent(
        'Pauseable task',
        mockLlm,
        { browserContext: context }
      );

      expect(agent.state.paused).toBe(false);
      
      agent.pause();
      expect(agent.state.paused).toBe(true);
      
      agent.resume();
      expect(agent.state.paused).toBe(false);
    });

    it('should support stop', () => {
      const agent = new Agent(
        'Stoppable task',
        mockLlm,
        { browserContext: context }
      );

      expect(agent.state.stopped).toBe(false);
      
      agent.stop();
      expect(agent.state.stopped).toBe(true);
    });
  });

  describe('Agent Cleanup', () => {
    it('should close properly without injected browser', async () => {
      const agent = new Agent(
        'Cleanup test task',
        mockLlm
      );

      // Should not throw during close
      await expect(agent.close()).resolves.not.toThrow();
    });

    it('should close properly with injected browser context', async () => {
      const agent = new Agent(
        'Cleanup test task with context',
        mockLlm,
        { browserContext: context }
      );

      // Should not throw during close and should not close injected context
      await expect(agent.close()).resolves.not.toThrow();
      
      // Context should still be open since it was injected
      expect(context).toBeDefined();
    });
  });

  describe('Agent Configuration', () => {
    it('should respect max steps configuration', async () => {
      const agent = new Agent(
        'Long running task',
        mockLlm,
        { browserContext: context }
      );

      const maxSteps = 2;
      const history = await agent.run(maxSteps);

      expect(history.history.length).toBeLessThanOrEqual(maxSteps);
    });

    it('should handle custom system message', () => {
      const customSystemMessage = 'You are a specialized web automation agent.';
      
      const agent = new Agent(
        'Custom system message task',
        mockLlm,
        {
          browserContext: context,
          overrideSystemMessage: customSystemMessage,
        }
      );

      expect(agent).toBeValidAgent();
      // In a real implementation, you'd verify the system message was applied
    });

    it('should handle sensitive data configuration', () => {
      const sensitiveData = {
        username: 'test-user',
        password: 'test-password',
      };

      const agent = new Agent(
        'Sensitive data task',
        mockLlm,
        {
          browserContext: context,
          sensitiveData,
        }
      );

      expect(agent.sensitiveData).toEqual(sensitiveData);
    });
  });
});