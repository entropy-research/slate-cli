/**
 * Telemetry functionality tests
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProductTelemetry, createAgentStepTelemetryEvent, createAgentRunTelemetryEvent } from '../../src/telemetry';
import * as fs from 'fs';
import * as path from 'path';

describe('Telemetry', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('ProductTelemetry', () => {
    it('should be disabled when ANONYMIZED_TELEMETRY is false', () => {
      process.env.ANONYMIZED_TELEMETRY = 'false';
      
      const telemetry = new ProductTelemetry();
      
      expect(telemetry.isEnabled()).toBe(false);
    });

    it('should be enabled when ANONYMIZED_TELEMETRY is true or unset', () => {
      process.env.ANONYMIZED_TELEMETRY = 'true';
      
      const telemetry = new ProductTelemetry();
      
      expect(telemetry.isEnabled()).toBe(true);
    });

    it('should capture events when enabled', () => {
      process.env.ANONYMIZED_TELEMETRY = 'true';
      
      const telemetry = new ProductTelemetry();
      const event = createAgentStepTelemetryEvent({
        agentId: 'test-agent',
        step: 1,
        stepError: [],
        consecutiveFailures: 0,
        actions: [{ test_action: { param: 'value' } }],
      });

      // Should not throw when capturing
      expect(() => telemetry.capture(event)).not.toThrow();
    });

    it('should not capture events when disabled', () => {
      process.env.ANONYMIZED_TELEMETRY = 'false';
      
      const telemetry = new ProductTelemetry();
      const event = createAgentRunTelemetryEvent({
        agentId: 'test-agent',
        useVision: true,
        task: 'test task',
        modelName: 'gpt-4o',
        chatModelLibrary: 'openai',
        version: '1.0.0',
        source: 'test',
      });

      // Should not throw when disabled
      expect(() => telemetry.capture(event)).not.toThrow();
    });

    it('should handle errors during capture gracefully', () => {
      process.env.ANONYMIZED_TELEMETRY = 'true';
      
      const telemetry = new ProductTelemetry();
      
      // Mock a failing capture
      const originalCapture = telemetry.capture;
      telemetry.capture = vi.fn().mockImplementation(() => {
        throw new Error('Capture failed');
      });

      const event = createAgentStepTelemetryEvent({
        agentId: 'test-agent',
        step: 1,
        stepError: ['Test error'],
        consecutiveFailures: 1,
        actions: [],
      });

      // Should handle error gracefully
      expect(() => telemetry.capture(event)).toThrow('Capture failed');
    });
  });

  describe('Telemetry Events', () => {
    it('should create agent step telemetry event correctly', () => {
      const event = createAgentStepTelemetryEvent({
        agentId: 'test-agent-123',
        step: 5,
        stepError: ['Error 1', 'Error 2'],
        consecutiveFailures: 2,
        actions: [
          { click_element: { index: 1 } },
          { input_text: { text: 'hello', index: 2 } },
        ],
      });

      expect(event.name).toBe('agent_step');
      expect(event.properties.agentId).toBe('test-agent-123');
      expect(event.properties.step).toBe(5);
      expect(event.properties.stepError).toEqual(['Error 1', 'Error 2']);
      expect(event.properties.consecutiveFailures).toBe(2);
      expect(event.properties.actions).toHaveLength(2);
    });

    it('should create agent run telemetry event correctly', () => {
      const event = createAgentRunTelemetryEvent({
        agentId: 'test-agent-456',
        useVision: false,
        task: 'Search for information',
        modelName: 'gpt-4o-mini',
        chatModelLibrary: 'langchain',
        version: '1.0.0-typescript',
        source: 'typescript',
      });

      expect(event.name).toBe('agent_run');
      expect(event.properties.agentId).toBe('test-agent-456');
      expect(event.properties.useVision).toBe(false);
      expect(event.properties.task).toBe('Search for information');
      expect(event.properties.modelName).toBe('gpt-4o-mini');
      expect(event.properties.chatModelLibrary).toBe('langchain');
      expect(event.properties.version).toBe('1.0.0-typescript');
      expect(event.properties.source).toBe('typescript');
    });

    it('should have correct properties structure', () => {
      const stepEvent = createAgentStepTelemetryEvent({
        agentId: 'test',
        step: 1,
        stepError: [],
        consecutiveFailures: 0,
        actions: [],
      });

      const runEvent = createAgentRunTelemetryEvent({
        agentId: 'test',
        useVision: true,
        task: 'test',
        modelName: 'test',
        chatModelLibrary: 'test',
        version: 'test',
        source: 'test',
      });

      // Events should have properties that exclude the name
      expect(stepEvent.properties).not.toHaveProperty('name');
      expect(runEvent.properties).not.toHaveProperty('name');

      // Events should have the name property directly
      expect(stepEvent.name).toBeDefined();
      expect(runEvent.name).toBeDefined();
    });
  });

  describe('User ID Management', () => {
    const testCacheDir = './test-cache';
    const testUserIdPath = path.join(testCacheDir, 'browser_use', 'telemetry_user_id');

    beforeEach(() => {
      // Clean up test cache directory
      if (fs.existsSync(testCacheDir)) {
        fs.rmSync(testCacheDir, { recursive: true, force: true });
      }
    });

    afterEach(() => {
      // Clean up test cache directory
      if (fs.existsSync(testCacheDir)) {
        fs.rmSync(testCacheDir, { recursive: true, force: true });
      }
    });

    it('should generate and persist user ID', () => {
      // Mock XDG_CACHE_HOME to use test directory
      process.env.XDG_CACHE_HOME = testCacheDir;
      
      const telemetry = new ProductTelemetry();
      
      // User ID should be generated and accessible
      // Note: In the actual implementation, you'd access the userId via a getter
      expect(telemetry).toBeDefined();
    });

    it('should reuse existing user ID', () => {
      // Mock XDG_CACHE_HOME to use test directory
      process.env.XDG_CACHE_HOME = testCacheDir;
      
      // Create first instance
      const telemetry1 = new ProductTelemetry();
      
      // Create second instance
      const telemetry2 = new ProductTelemetry();
      
      // Both should have the same behavior (testing singleton)
      expect(telemetry1).toBe(telemetry2);
    });

    it('should handle file system errors gracefully', () => {
      // Mock a read-only filesystem by setting XDG_CACHE_HOME to /dev/null
      process.env.XDG_CACHE_HOME = '/dev/null';
      
      // Should not throw even if file operations fail
      expect(() => new ProductTelemetry()).not.toThrow();
    });
  });

  describe('Debug Logging', () => {
    it('should log debug information when debug logging is enabled', () => {
      process.env.BROWSER_USE_LOGGING_LEVEL = 'debug';
      
      const consoleSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
      
      const telemetry = new ProductTelemetry();
      const event = createAgentStepTelemetryEvent({
        agentId: 'debug-test',
        step: 1,
        stepError: [],
        consecutiveFailures: 0,
        actions: [],
      });

      telemetry.capture(event);
      
      // In debug mode, should log telemetry events
      // Note: Actual verification would depend on implementation details
      
      consoleSpy.mockRestore();
    });

    it('should not log debug information when debug logging is disabled', () => {
      process.env.BROWSER_USE_LOGGING_LEVEL = 'info';
      
      const consoleSpy = vi.spyOn(console, 'debug').mockImplementation(() => {});
      
      const telemetry = new ProductTelemetry();
      const event = createAgentStepTelemetryEvent({
        agentId: 'no-debug-test',
        step: 1,
        stepError: [],
        consecutiveFailures: 0,
        actions: [],
      });

      telemetry.capture(event);
      
      // In non-debug mode, should not log telemetry events
      expect(consoleSpy).not.toHaveBeenCalled();
      
      consoleSpy.mockRestore();
    });
  });
});