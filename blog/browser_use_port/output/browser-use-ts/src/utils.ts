import * as os from 'os';
import * as process from 'process';
import { createWriteStream } from 'fs';

// Global flag to prevent duplicate exit messages
let exiting = false;

// Logger interface - will be replaced with actual logger when available
interface Logger {
  debug(message: string): void;
  warning(message: string): void;
  error(message: string): void;
}

// Simple console logger for now
const logger: Logger = {
  debug: (message: string) => console.debug(message),
  warning: (message: string) => console.warn(message),
  error: (message: string) => console.error(message),
};

/**
 * A modular and reusable signal handling system for managing SIGINT (Ctrl+C), SIGTERM,
 * and other signals in Node.js applications.
 *
 * This class provides:
 * - Configurable signal handling for SIGINT and SIGTERM
 * - Support for custom pause/resume callbacks
 * - Management of process state across signals
 * - Standardized handling of first and second Ctrl+C presses
 * - Cross-platform compatibility (with simplified behavior on Windows)
 */
export class SignalHandler {
  private pauseCallback?: () => void;
  private resumeCallback?: () => void;
  private customExitCallback?: () => void;
  private exitOnSecondInt: boolean;
  private interruptibleTaskPatterns: string[];
  private isWindows: boolean;
  private ctrlCPressed = false;
  private waitingForInput = false;
  private originalSigintHandler?: NodeJS.SignalsListener;
  private originalSigtermHandler?: NodeJS.SignalsListener;

  constructor(options: {
    pauseCallback?: () => void;
    resumeCallback?: () => void;
    customExitCallback?: () => void;
    exitOnSecondInt?: boolean;
    interruptibleTaskPatterns?: string[];
  } = {}) {
    this.pauseCallback = options.pauseCallback;
    this.resumeCallback = options.resumeCallback;
    this.customExitCallback = options.customExitCallback;
    this.exitOnSecondInt = options.exitOnSecondInt ?? true;
    this.interruptibleTaskPatterns = options.interruptibleTaskPatterns ?? ['step', 'multi_act', 'get_next_action'];
    this.isWindows = os.platform() === 'win32';
  }

  /**
   * Register signal handlers for SIGINT and SIGTERM.
   */
  register(): void {
    try {
      if (this.isWindows) {
        // On Windows, use simple signal handling with immediate exit on Ctrl+C
        const windowsHandler = () => {
          console.error('\n\n🛑 Got Ctrl+C. Exiting immediately on Windows...\n');
          // Run the custom exit callback if provided
          if (this.customExitCallback) {
            this.customExitCallback();
          }
          process.exit(0);
        };

        this.originalSigintHandler = windowsHandler;
        process.on('SIGINT', windowsHandler);
      } else {
        // On Unix-like systems, use more sophisticated handling
        const sigintHandler = () => this.sigintHandler();
        const sigtermHandler = () => this.sigtermHandler();

        this.originalSigintHandler = sigintHandler;
        this.originalSigtermHandler = sigtermHandler;

        process.on('SIGINT', sigintHandler);
        process.on('SIGTERM', sigtermHandler);
      }
    } catch (error) {
      // There are situations where signal handlers are not supported
      logger.warning(`Could not register signal handlers: ${error}`);
    }
  }

  /**
   * Unregister signal handlers and restore original handlers if possible.
   */
  unregister(): void {
    try {
      if (this.originalSigintHandler) {
        process.removeListener('SIGINT', this.originalSigintHandler);
      }
      if (this.originalSigtermHandler) {
        process.removeListener('SIGTERM', this.originalSigtermHandler);
      }
    } catch (error) {
      logger.warning(`Error while unregistering signal handlers: ${error}`);
    }
  }

  /**
   * Handle a second Ctrl+C press by performing cleanup and exiting.
   */
  private handleSecondCtrlC(): void {
    if (!exiting) {
      exiting = true;

      // Call custom exit callback if provided
      if (this.customExitCallback) {
        try {
          this.customExitCallback();
        } catch (error) {
          logger.error(`Error in exit callback: ${error}`);
        }
      }
    }

    // Force immediate exit
    console.error('\n\n🛑  Got second Ctrl+C. Exiting immediately...\n');
    // Clear any color codes
    process.stderr.write('\r\x1b[0m');
    process.stdout.write('\r\x1b[0m');
    process.exit(0);
  }

  /**
   * SIGINT (Ctrl+C) handler.
   *
   * First Ctrl+C: Cancel current operations and pause.
   * Second Ctrl+C: Exit immediately if exitOnSecondInt is true.
   */
  private sigintHandler(): void {
    if (exiting) {
      // Already exiting, force exit immediately
      process.exit(0);
    }

    if (this.ctrlCPressed) {
      // If we're waiting for input, let the pause method handle it
      if (this.waitingForInput) {
        return;
      }

      // Second Ctrl+C - exit immediately if configured to do so
      if (this.exitOnSecondInt) {
        this.handleSecondCtrlC();
      }
    }

    // Mark that Ctrl+C was pressed
    this.ctrlCPressed = true;

    // Call pause callback if provided
    if (this.pauseCallback) {
      try {
        this.pauseCallback();
      } catch (error) {
        logger.error(`Error in pause callback: ${error}`);
      }
    }

    // Log pause message
    console.error('----------------------------------------------------------------------');
  }

  /**
   * SIGTERM handler.
   *
   * Always exits the program completely.
   */
  private sigtermHandler(): void {
    if (!exiting) {
      exiting = true;
      console.error('\n\n🛑 SIGTERM received. Exiting immediately...\n\n');

      // Call custom exit callback if provided
      if (this.customExitCallback) {
        this.customExitCallback();
      }
    }

    process.exit(0);
  }

  /**
   * Wait for user input to resume or exit.
   *
   * This method should be called after handling the first Ctrl+C.
   */
  async waitForResume(): Promise<void> {
    // Set flag to indicate we're waiting for input
    this.waitingForInput = true;

    const green = '\x1b[32;1m';
    const red = '\x1b[31m';
    const blink = '\x1b[33;5m';
    const unblink = '\x1b[0m';
    const reset = '\x1b[0m';

    try {
      console.error(
        `➡️  Press ${green}[Enter]${reset} to resume or ${red}[Ctrl+C]${reset} again to exit${blink}...${unblink} `
      );

      // Wait for input using readline
      const readline = require('readline');
      const rl = readline.createInterface({
        input: process.stdin,
        output: process.stderr,
      });

      await new Promise<void>((resolve, reject) => {
        const originalHandler = process.listeners('SIGINT')[0];
        
        // Temporarily handle SIGINT to catch second Ctrl+C
        const tempHandler = () => {
          rl.close();
          reject(new Error('KeyboardInterrupt'));
        };

        process.removeListener('SIGINT', originalHandler);
        process.on('SIGINT', tempHandler);

        rl.question('', () => {
          rl.close();
          process.removeListener('SIGINT', tempHandler);
          process.on('SIGINT', originalHandler);
          resolve();
        });
      });

      // Call resume callback if provided
      if (this.resumeCallback) {
        this.resumeCallback();
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'KeyboardInterrupt') {
        // Use the shared method to handle second Ctrl+C
        this.handleSecondCtrlC();
      }
      throw error;
    } finally {
      this.waitingForInput = false;
    }
  }

  /**
   * Reset state after resuming.
   */
  reset(): void {
    this.ctrlCPressed = false;
    this.waitingForInput = false;
  }
}

/**
 * Decorator for timing synchronous function execution
 */
export function timeExecutionSync(additionalText: string = '') {
  return function <T extends (...args: any[]) => any>(
    target: any,
    propertyName: string,
    descriptor: TypedPropertyDescriptor<T>
  ): TypedPropertyDescriptor<T> | void {
    const method = descriptor.value!;

    descriptor.value = function (...args: any[]) {
      const startTime = Date.now();
      const result = method.apply(this, args);
      const executionTime = (Date.now() - startTime) / 1000;
      logger.debug(`${additionalText} Execution time: ${executionTime.toFixed(2)} seconds`);
      return result;
    } as T;

    return descriptor;
  };
}

/**
 * Decorator for timing asynchronous function execution
 */
export function timeExecutionAsync(additionalText: string = '') {
  return function <T extends (...args: any[]) => Promise<any>>(
    target: any,
    propertyName: string,
    descriptor: TypedPropertyDescriptor<T>
  ): TypedPropertyDescriptor<T> | void {
    const method = descriptor.value!;

    descriptor.value = async function (...args: any[]) {
      const startTime = Date.now();
      const result = await method.apply(this, args);
      const executionTime = (Date.now() - startTime) / 1000;
      logger.debug(`${additionalText} Execution time: ${executionTime.toFixed(2)} seconds`);
      return result;
    } as T;

    return descriptor;
  };
}

/**
 * Singleton decorator
 */
export function singleton<T extends new (...args: any[]) => any>(constructor: T): T {
  let instance: T | null = null;

  return class extends constructor {
    constructor(...args: any[]) {
      if (instance) {
        return instance;
      }
      super(...args);
      instance = this as any;
      return instance;
    }
  } as T;
}

/**
 * Check if required environment variables are set
 */
export function checkEnvVariables(keys: string[], anyOrAll: 'any' | 'all' = 'all'): boolean {
  const checkFunction = anyOrAll === 'all' ? keys.every.bind(keys) : keys.some.bind(keys);
  return checkFunction((key: string) => {
    const value = process.env[key];
    return value !== undefined && value.trim() !== '';
  });
}

/**
 * Function wrapper for timing synchronous functions
 */
export function timeExecutionSyncWrapper<T extends (...args: any[]) => any>(
  func: T,
  additionalText: string = ''
): T {
  return ((...args: any[]) => {
    const startTime = Date.now();
    const result = func(...args);
    const executionTime = (Date.now() - startTime) / 1000;
    logger.debug(`${additionalText} Execution time: ${executionTime.toFixed(2)} seconds`);
    return result;
  }) as T;
}

/**
 * Function wrapper for timing asynchronous functions
 */
export function timeExecutionAsyncWrapper<T extends (...args: any[]) => Promise<any>>(
  func: T,
  additionalText: string = ''
): T {
  return (async (...args: any[]) => {
    const startTime = Date.now();
    const result = await func(...args);
    const executionTime = (Date.now() - startTime) / 1000;
    logger.debug(`${additionalText} Execution time: ${executionTime.toFixed(2)} seconds`);
    return result;
  }) as T;
}

// Additional utility functions that index.ts expects
export function highlightElements(elements: any[]): void {
  // Placeholder implementation for highlighting elements
  console.debug('highlightElements called with', elements.length, 'elements');
}

export function removeHighlights(): void {
  // Placeholder implementation for removing highlights
  console.debug('removeHighlights called');
}