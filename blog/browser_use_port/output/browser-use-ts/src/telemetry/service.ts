import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { BaseTelemetryEvent } from './views';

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

// PostHog interface for analytics
interface PostHogClient {
  capture(userId: string, eventName: string, properties: Record<string, any>): void;
  shutdown(): void;
}

// Mock PostHog implementation for when actual PostHog is not available
class MockPostHogClient implements PostHogClient {
  capture(userId: string, eventName: string, properties: Record<string, any>): void {
    // Mock implementation - in production, would use actual PostHog client
    if (process.env.NODE_ENV === 'development') {
      console.debug(`[Telemetry] ${eventName}:`, properties);
    }
  }

  shutdown(): void {
    // Mock implementation
  }
}

// PostHog event settings
const POSTHOG_EVENT_SETTINGS = {
  process_person_profile: true,
};

function getXdgCacheHome(): string {
  const homeDir = os.homedir();
  const defaultPath = path.join(homeDir, '.cache');
  const envVar = process.env.XDG_CACHE_HOME;
  
  if (envVar && path.isAbsolute(envVar)) {
    return envVar;
  }
  
  return defaultPath;
}

// Singleton decorator implementation
function singleton<T extends new (...args: any[]) => any>(constructor: T): T {
  let instance: InstanceType<T>;
  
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
export class ProductTelemetry {
  private static readonly USER_ID_PATH = path.join(
    getXdgCacheHome(),
    'browser_use',
    'telemetry_user_id'
  );
  private static readonly PROJECT_API_KEY = 'phc_F8JMNjW1i2KbGUTaW1unnDdLSPCoyc52SGRU0JecaUh';
  private static readonly HOST = 'https://eu.i.posthog.com';
  private static readonly UNKNOWN_USER_ID = 'UNKNOWN';

  private posthogClient: PostHogClient | null = null;
  private debugLogging: boolean;
  private currentUserId: string | null = null;

  constructor() {
    const telemetryDisabled = process.env.ANONYMIZED_TELEMETRY?.toLowerCase() === 'false';
    this.debugLogging = process.env.BROWSER_USE_LOGGING_LEVEL?.toLowerCase() === 'debug';

    if (telemetryDisabled) {
      this.posthogClient = null;
    } else {
      logger.info(
        'Anonymized telemetry enabled. See https://docs.browser-use.com/development/telemetry for more information.'
      );
      
      try {
        // In a real implementation, you would initialize the actual PostHog client here
        // For now, we use a mock implementation
        this.posthogClient = new MockPostHogClient();
        
        // Uncomment below for actual PostHog integration:
        // const PostHog = require('posthog-node');
        // this.posthogClient = new PostHog(
        //   ProductTelemetry.PROJECT_API_KEY,
        //   { host: ProductTelemetry.HOST }
        // );

      } catch (error) {
        logger.warning(`Failed to initialize PostHog client: ${error}`);
        this.posthogClient = null;
      }
    }

    if (this.posthogClient === null) {
      logger.debug('Telemetry disabled');
    }
  }

  capture(event: BaseTelemetryEvent): void {
    if (this.posthogClient === null) {
      return;
    }

    if (this.debugLogging) {
      logger.debug(`Telemetry event: ${event.name} ${JSON.stringify(event.properties)}`);
    }
    
    this.directCapture(event);
  }

  private directCapture(event: BaseTelemetryEvent): void {
    if (this.posthogClient === null) {
      return;
    }

    try {
      this.posthogClient.capture(
        this.userId,
        event.name,
        { ...event.properties, ...POSTHOG_EVENT_SETTINGS }
      );
    } catch (error) {
      logger.error(`Failed to send telemetry event ${event.name}: ${error}`);
    }
  }

  private get userId(): string {
    if (this.currentUserId) {
      return this.currentUserId;
    }

    try {
      if (!fs.existsSync(ProductTelemetry.USER_ID_PATH)) {
        // Create directory if it doesn't exist
        const dir = path.dirname(ProductTelemetry.USER_ID_PATH);
        fs.mkdirSync(dir, { recursive: true });
        
        // Generate new user ID
        const newUserId = uuidv4();
        fs.writeFileSync(ProductTelemetry.USER_ID_PATH, newUserId, 'utf8');
        this.currentUserId = newUserId;
      } else {
        // Read existing user ID
        this.currentUserId = fs.readFileSync(ProductTelemetry.USER_ID_PATH, 'utf8').trim();
      }
    } catch (error) {
      logger.debug(`Failed to read/write user ID file: ${error}`);
      this.currentUserId = ProductTelemetry.UNKNOWN_USER_ID;
    }

    return this.currentUserId;
  }

  // Utility methods
  isEnabled(): boolean {
    return this.posthogClient !== null;
  }

  async shutdown(): Promise<void> {
    if (this.posthogClient) {
      try {
        this.posthogClient.shutdown();
      } catch (error) {
        logger.error(`Error shutting down telemetry client: ${error}`);
      }
    }
  }

  // Static factory method for creating singleton instance
  static getInstance(): ProductTelemetry {
    return new ProductTelemetry();
  }
}

// Export singleton instance
export const telemetry = ProductTelemetry.getInstance();

// Export types and classes
export { BaseTelemetryEvent };
export * from './views';