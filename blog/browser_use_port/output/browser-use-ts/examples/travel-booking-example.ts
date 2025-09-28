/**
 * Travel Booking Example
 * 
 * This example demonstrates using the browser-use library to find flights
 * on travel booking websites like Kayak.
 * 
 * Requirements:
 * - Set OPENAI_API_KEY in your environment variables
 * - Run: npm install browser-use-ts
 */

import { Agent, BrowserConfig, Browser } from '../src';
import { ChatOpenAI } from '@langchain/openai';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Initialize the OpenAI model with specific settings for travel tasks
const llm = new ChatOpenAI({
  modelName: 'gpt-4o',
  temperature: 0.0,
  maxTokens: 4000,
});

// Configure browser for travel booking (some sites detect automation)
const browserConfig: BrowserConfig = {
  headless: false, // Show browser for travel sites that detect automation
  disableSecurity: false,
  newContextConfig: {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 720 },
    waitBetweenActions: 2000, // Wait 2 seconds between actions
  }
};

const browser = new Browser(browserConfig);

// Define the travel search task
const task = 'Go to kayak.com and find the cheapest flight from Zurich to San Francisco on 2025-05-01. Show me the airline, price, and departure time of the best option.';

// Create agent with custom browser configuration
const agent = new Agent(task, llm, {
  browser,
  useVision: true,
  maxFailures: 5,
  retryDelay: 15, // Wait longer between retries for travel sites
  includeAttributes: [
    'title', 'type', 'name', 'role', 'aria-label', 'placeholder', 
    'value', 'alt', 'data-testid', 'class', 'id'
  ],
  saveConversationPath: './travel-search-conversation.txt',
});

async function main() {
  try {
    console.log('🛫 Starting travel booking agent...');
    console.log(`Task: ${task}`);
    console.log('Note: Browser will be visible to handle potential CAPTCHAs');
    
    // Run the agent with more steps for complex travel sites
    const history = await agent.run(25);
    
    console.log('\n🎉 Travel search completed!');
    console.log(`Total steps taken: ${history.history.length}`);
    
    // Display results
    if (history.isSuccessful()) {
      console.log('✅ Flight search completed successfully');
      const finalResult = history.finalResult();
      if (finalResult) {
        console.log('\n📋 Flight Information:');
        console.log(finalResult);
      }
      
      // Save the search history for review
      history.saveToFile('./travel-search-history.json');
      console.log('\n💾 Search history saved to travel-search-history.json');
      
    } else {
      console.log('❌ Flight search was not completed successfully');
      const errors = history.errors();
      if (errors.length > 0) {
        console.log('Errors encountered:');
        errors.forEach((error, index) => {
          if (error) console.log(`${index + 1}. ${error}`);
        });
      }
    }
    
  } catch (error) {
    console.error('❌ Error running travel booking agent:', error);
  } finally {
    console.log('\n🧹 Cleaning up...');
    await agent.close();
  }
}

// Handle interruption gracefully
process.on('SIGINT', async () => {
  console.log('\n⏸️ Received interrupt signal, pausing agent...');
  agent.pause();
  
  console.log('Press Enter to resume or Ctrl+C again to exit...');
  process.stdin.once('data', () => {
    console.log('▶️ Resuming agent...');
    agent.resume();
  });
  
  // Handle second interrupt
  process.on('SIGINT', async () => {
    console.log('\n🛑 Forcing exit...');
    await agent.close();
    process.exit(0);
  });
});

// Run the example
if (require.main === module) {
  main().catch(console.error);
}

export { main };