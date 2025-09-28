/**
 * Basic Browser-Use TypeScript Example
 * 
 * This example demonstrates the simplest way to use the browser-use library
 * to automate web browsing tasks with an AI agent.
 * 
 * Requirements:
 * - Set OPENAI_API_KEY in your environment variables
 * - Run: npm install browser-use-ts
 */

import { Agent } from '../src';
import { ChatOpenAI } from '@langchain/openai';

// Initialize the OpenAI model
const llm = new ChatOpenAI({
  modelName: 'gpt-4o',
  temperature: 0.0,
});

// Define the task for the agent
const task = 'Go to amazon.com, search for laptop, sort by best rating, and give me the price of the first result';

// Create the agent
const agent = new Agent(task, llm);

async function main() {
  try {
    console.log('Starting browser automation agent...');
    console.log(`Task: ${task}`);
    
    // Run the agent with a maximum of 10 steps
    const history = await agent.run(10);
    
    console.log('Agent completed successfully!');
    console.log(`Total steps taken: ${history.history.length}`);
    
    // Check if the task was completed successfully
    if (history.isSuccessful()) {
      console.log('✅ Task completed successfully');
      const finalResult = history.finalResult();
      if (finalResult) {
        console.log('Final result:', finalResult);
      }
    } else {
      console.log('❌ Task was not completed successfully');
    }
    
  } catch (error) {
    console.error('Error running agent:', error);
  } finally {
    // Clean up
    await agent.close();
  }
}

// Handle process termination gracefully
process.on('SIGINT', async () => {
  console.log('\nReceived SIGINT, shutting down gracefully...');
  await agent.close();
  process.exit(0);
});

// Run the example
if (require.main === module) {
  main().catch(console.error);
}

export { main };