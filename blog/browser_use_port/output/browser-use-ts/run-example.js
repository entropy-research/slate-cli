// Simple working example with OpenAI
const { Agent } = require('./dist/index.js');
const { ChatOpenAI } = require('@langchain/openai');
require('dotenv').config();

async function runExample() {
  console.log('🚀 Starting browser-use with OpenAI example...');
  
  // Check if API key is set
  if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY === 'your_openai_api_key_here') {
    console.error('❌ Please set your OPENAI_API_KEY in the .env file');
    console.log('1. Get your API key from: https://platform.openai.com/api-keys');
    console.log('2. Edit the .env file and replace "your_openai_api_key_here" with your actual key');
    console.log('3. Run this script again');
    return;
  }

  let agent;
  
  try {
    // Initialize OpenAI model
    console.log('🤖 Initializing OpenAI model...');
    const llm = new ChatOpenAI({
      modelName: 'gpt-4o-mini', // Using mini for cost efficiency
      temperature: 0.0,
      maxTokens: 1000,
    });

    // Define a simple task
    const task = 'Go to google.com and search for "browser automation" - then tell me the title of the first result';

    console.log(`📋 Task: ${task}`);
    console.log('');

    // Create the agent
    console.log('🧠 Creating agent...');
    agent = new Agent(task, llm, {
      useVision: false,  // Disable vision to reduce costs
      maxSteps: 5,       // Limit steps for demo
      headless: false,   // Show browser window so you can see what's happening
    });

    console.log('✅ Agent created successfully');
    console.log('🌐 Opening browser and starting automation...');
    console.log('');

    // Run the agent
    const history = await agent.run();
    
    console.log('');
    console.log('🎉 Agent completed!');
    console.log(`📊 Total steps taken: ${history.history.length}`);
    
    // Check results
    if (history.isSuccessful()) {
      console.log('✅ Task completed successfully');
      const finalResult = history.finalResult();
      if (finalResult) {
        console.log('📝 Final result:', finalResult);
      }
    } else {
      console.log('⚠️ Task was not completed successfully');
      console.log('This might be due to the simple demo setup - try the more advanced examples for better results');
    }
    
  } catch (error) {
    console.error('❌ Error running agent:', error.message);
    if (error.message.includes('API key')) {
      console.log('💡 Make sure your OpenAI API key is correct and has sufficient credits');
    }
  } finally {
    // Clean up
    if (agent) {
      console.log('🧹 Cleaning up...');
      await agent.close();
    }
    console.log('✨ Done!');
  }
}

// Handle process termination gracefully
process.on('SIGINT', async () => {
  console.log('\n⏹️ Stopping...');
  process.exit(0);
});

// Run the example
runExample().catch(console.error);