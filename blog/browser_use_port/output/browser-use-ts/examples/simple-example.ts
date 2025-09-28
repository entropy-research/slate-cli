import { Agent } from '../src';
import { ChatOpenAI } from '@langchain/openai';

async function main() {
  // Initialize the OpenAI model
  const llm = new ChatOpenAI({
    modelName: 'gpt-4o',
    temperature: 0.0,
  });

  // Define the task for the agent
  const task = 'Go to google.com and search for "typescript"';

  // Create the agent
  const agent = new Agent(task, llm, { maxSteps: 5 });

  try {
    console.log('Starting simple browser automation agent...');
    console.log(`Task: ${task}`);
    
    // Run the agent with a maximum of 5 steps
    const history = await agent.run(5);
    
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

main().catch(console.error);