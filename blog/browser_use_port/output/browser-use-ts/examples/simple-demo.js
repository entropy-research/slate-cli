// Simple demo of the TypeScript browser-use library
const { Agent, Browser } = require('../dist/index.js');

async function runSimpleDemo() {
  console.log('🚀 Starting browser-use TypeScript demo...');
  
  try {
    // Create a simple mock LLM for testing
    const mockLLM = {
      constructor: { name: 'MockLLM' },
      async invoke(input) {
        console.log('LLM called with:', input.length, 'characters');
        // Return a simple mock response
        return {
          content: JSON.stringify({
            current_state: {
              evaluation_previous_goal: "Starting the task",
              memory: "Beginning browser automation",
              next_goal: "Navigate to a website"
            },
            action: [{ done: { success: true, text: "Demo completed successfully" } }]
          })
        };
      }
    };

    // Create agent with mock LLM for testing
    const agent = new Agent(
      'Navigate to Google and search for "TypeScript"',  // task
      mockLLM,                                           // llm
      {
        useVision: false,  // Disable vision for simple demo
        maxSteps: 3        // Limit steps for demo
      }
    );

    console.log('✓ Agent created successfully');
    console.log('✓ Demo completed - ready for real LLM integration');
    
    await agent.close();
    
  } catch (error) {
    console.error('Demo failed:', error.message);
  }
}

if (require.main === module) {
  runSimpleDemo();
}

module.exports = { runSimpleDemo };