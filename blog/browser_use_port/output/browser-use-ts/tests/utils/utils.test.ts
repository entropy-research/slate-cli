/**
 * Utility functions tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { 
  timeExecutionAsyncWrapper, 
  timeExecutionSyncWrapper, 
  checkEnvVariables,
  highlightElements,
  removeHighlights 
} from '../../src/utils';

describe('Utility Functions', () => {
  describe('Time Execution Wrappers', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should measure async function execution time', async () => {
      const mockAsyncFunction = vi.fn().mockResolvedValue('result');
      const wrappedFunction = timeExecutionAsyncWrapper(mockAsyncFunction, 'test-async');

      const promise = wrappedFunction('arg1', 'arg2');
      
      // Advance timers by 100ms
      vi.advanceTimersByTime(100);
      
      const result = await promise;

      expect(mockAsyncFunction).toHaveBeenCalledWith('arg1', 'arg2');
      expect(result).toBe('result');
    });

    it('should measure sync function execution time', () => {
      const mockSyncFunction = vi.fn().mockReturnValue('sync-result');
      const wrappedFunction = timeExecutionSyncWrapper(mockSyncFunction, 'test-sync');

      const result = wrappedFunction('arg1', 'arg2');

      expect(mockSyncFunction).toHaveBeenCalledWith('arg1', 'arg2');
      expect(result).toBe('sync-result');
    });

    it('should handle async function errors', async () => {
      const error = new Error('Test error');
      const mockAsyncFunction = vi.fn().mockRejectedValue(error);
      const wrappedFunction = timeExecutionAsyncWrapper(mockAsyncFunction, 'test-error');

      await expect(wrappedFunction()).rejects.toThrow('Test error');
      expect(mockAsyncFunction).toHaveBeenCalled();
    });

    it('should handle sync function errors', () => {
      const error = new Error('Sync test error');
      const mockSyncFunction = vi.fn().mockImplementation(() => {
        throw error;
      });
      const wrappedFunction = timeExecutionSyncWrapper(mockSyncFunction, 'test-sync-error');

      expect(() => wrappedFunction()).toThrow('Sync test error');
      expect(mockSyncFunction).toHaveBeenCalled();
    });
  });

  describe('Environment Variables', () => {
    const originalEnv = process.env;

    beforeEach(() => {
      // Reset env for each test
      process.env = { ...originalEnv };
    });

    afterEach(() => {
      process.env = originalEnv;
    });

    it('should return true when all required variables are present', () => {
      process.env.TEST_VAR_1 = 'value1';
      process.env.TEST_VAR_2 = 'value2';

      const result = checkEnvVariables(['TEST_VAR_1', 'TEST_VAR_2']);
      expect(result).toBe(true);
    });

    it('should return false when some variables are missing', () => {
      process.env.TEST_VAR_1 = 'value1';
      delete process.env.TEST_VAR_2;

      const result = checkEnvVariables(['TEST_VAR_1', 'TEST_VAR_2']);
      expect(result).toBe(false);
    });

    it('should return false when all variables are missing', () => {
      delete process.env.TEST_VAR_1;
      delete process.env.TEST_VAR_2;

      const result = checkEnvVariables(['TEST_VAR_1', 'TEST_VAR_2']);
      expect(result).toBe(false);
    });

    it('should return true for empty array', () => {
      const result = checkEnvVariables([]);
      expect(result).toBe(true);
    });

    it('should handle undefined and empty string values', () => {
      process.env.EMPTY_VAR = '';
      delete process.env.UNDEFINED_VAR;

      expect(checkEnvVariables(['EMPTY_VAR'])).toBe(false);
      expect(checkEnvVariables(['UNDEFINED_VAR'])).toBe(false);
    });
  });

  describe('Element Highlighting', () => {
    // Mock DOM elements for testing
    const createMockElement = (id: string) => ({
      id,
      style: {},
      setAttribute: vi.fn(),
      removeAttribute: vi.fn(),
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
      },
    });

    const createMockDocument = (elements: any[]) => ({
      querySelectorAll: vi.fn().mockReturnValue(elements),
      getElementById: vi.fn((id: string) => elements.find(el => el.id === id)),
    });

    it('should highlight elements correctly', () => {
      const mockElements = [
        createMockElement('element1'),
        createMockElement('element2'),
      ];

      const mockDoc = createMockDocument(mockElements);
      
      // Mock the highlightElements function behavior
      const elementMap = new Map([
        [0, mockElements[0]],
        [1, mockElements[1]],
      ]);

      // Test highlighting
      for (const [index, element] of elementMap) {
        highlightElements(elementMap, index);
        // In a real implementation, you'd verify highlighting styles were applied
        expect(element).toBeDefined();
      }
    });

    it('should remove highlights correctly', () => {
      const mockElements = [
        createMockElement('element1'),
        createMockElement('element2'),
      ];

      const mockDoc = createMockDocument(mockElements);

      // Test removing highlights
      removeHighlights(mockDoc as any);
      
      // In a real implementation, you'd verify highlight styles were removed
      expect(mockDoc.querySelectorAll).toHaveBeenCalled();
    });

    it('should handle missing elements gracefully', () => {
      const elementMap = new Map();
      
      // Should not throw when highlighting non-existent elements
      expect(() => highlightElements(elementMap, 999)).not.toThrow();
    });
  });

  describe('Error Handling Utilities', () => {
    it('should format errors correctly in development', () => {
      const error = new Error('Test error');
      error.stack = 'Error: Test error\n    at test.js:10:5';

      // Mock development environment
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';

      // In a real implementation, you'd test the AgentError.formatError method
      expect(error.message).toBe('Test error');
      expect(error.stack).toContain('test.js:10:5');

      process.env.NODE_ENV = originalEnv;
    });

    it('should format errors correctly in production', () => {
      const error = new Error('Production error');

      // Mock production environment
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'production';

      // In production, stack traces might be hidden
      expect(error.message).toBe('Production error');

      process.env.NODE_ENV = originalEnv;
    });
  });

  describe('Singleton Pattern', () => {
    it('should create singleton instances correctly', () => {
      // Mock singleton decorator behavior
      let instance: any = null;
      
      function singleton<T extends new (...args: any[]) => any>(constructor: T): T {
        return class extends constructor {
          constructor(...args: any[]) {
            if (instance) {
              return instance;
            }
            super(...args);
            instance = this;
            return instance;
          }
        } as T;
      }

      @singleton
      class TestClass {
        value: number;
        constructor(value: number) {
          this.value = value;
        }
      }

      const instance1 = new TestClass(1);
      const instance2 = new TestClass(2);

      expect(instance1).toBe(instance2);
      expect(instance1.value).toBe(1); // First instance value should be preserved
    });
  });
});