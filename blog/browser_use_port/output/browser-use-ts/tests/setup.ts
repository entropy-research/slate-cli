/**
 * Global test setup for browser-use-ts
 * This file is run before all tests to set up the testing environment
 */

import { beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import * as dotenv from 'dotenv';

// Load environment variables for testing
dotenv.config({ path: '.env.test' });

// Global test timeout
const GLOBAL_TIMEOUT = 30000;

// Mock console methods in test environment to reduce noise
const originalConsole = { ...console };

beforeAll(async () => {
  // Setup global test environment
  console.log('Setting up browser-use-ts test environment...');
  
  // Mock console methods in test environment (optional)
  if (process.env.NODE_ENV === 'test') {
    console.debug = () => {}; // Suppress debug logs in tests
    console.info = originalConsole.info; // Keep info logs
    console.warn = originalConsole.warn; // Keep warnings
    console.error = originalConsole.error; // Keep errors
  }
}, GLOBAL_TIMEOUT);

afterAll(async () => {
  // Global cleanup
  console.log('Cleaning up browser-use-ts test environment...');
  
  // Restore console
  Object.assign(console, originalConsole);
}, GLOBAL_TIMEOUT);

beforeEach(() => {
  // Setup before each test
  // Reset any global state if needed
});

afterEach(() => {
  // Cleanup after each test
  // Clear any test-specific state
});

// Global test utilities
declare global {
  namespace Vi {
    interface Matchers<R> {
      toBeValidAgent(): R;
      toHaveAction(actionName: string): R;
    }
  }
}

// Custom matchers for browser-use specific assertions
expect.extend({
  toBeValidAgent(received: any) {
    const { isNot } = this;
    const pass = received && 
                 typeof received.run === 'function' &&
                 typeof received.close === 'function' &&
                 received.task && 
                 received.llm;

    return {
      pass,
      message: () => 
        isNot 
          ? `Expected not to be a valid agent`
          : `Expected to be a valid agent with task, llm, run(), and close() methods`,
    };
  },

  toHaveAction(received: any, actionName: string) {
    const { isNot } = this;
    const actions = received?.history?.history || [];
    const hasAction = actions.some((historyItem: any) => 
      historyItem.modelOutput?.action?.some((action: any) => 
        typeof action === 'object' && actionName in action
      )
    );

    return {
      pass: hasAction,
      message: () =>
        isNot
          ? `Expected agent history not to contain action "${actionName}"`
          : `Expected agent history to contain action "${actionName}"`,
    };
  },
});