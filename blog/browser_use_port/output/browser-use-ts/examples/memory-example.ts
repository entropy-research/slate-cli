/**
 * Memory-Enhanced Agent Example
 * 
 * This example demonstrates using the browser-use library with memory
 * to handle complex, multi-step tasks that benefit from remembering
 * previous actions and context.
 * 
 * Requirements:
 * - Set OPENAI_API_KEY in your environment variables  
 * - Run: npm install browser-use-ts
 */

import { Agent, Controller, BrowserConfig, Browser } from '../src';
import { MemoryConfig } from '../src/agent/memory/views';
import { ChatOpenAI } from '@langchain/openai';
import * as dotenv from 'dotenv';
import * as fs from 'fs/promises';

// Load environment variables
dotenv.config();

// Initialize models
const llm = new ChatOpenAI({
  modelName: 'gpt-4o-mini', // Using mini for cost efficiency with memory
  temperature: 0.1,
});

// Configure memory settings
const memoryConfig: MemoryConfig = {
  agentId: 'documentation-crawler',
  memoryInterval: 5, // Create memory every 5 steps
  embedderProvider: 'openai',
  embedderModel: 'text-embedding-3-small',
  embedderDims: 1536,
  llmInstance: llm,
};

// Configure browser for documentation crawling
const browserConfig: BrowserConfig = {
  headless: true, // Run headless for efficiency
  newContextConfig: {
    viewport: { width: 1200, height: 800 },
    waitBetweenActions: 1000,
  }
};

const browser = new Browser(browserConfig);

// URLs to visit and summarize
const urlsToVisit = [
  'https://docs.browser-use.com/introduction',
  'https://docs.browser-use.com/quickstart', 
  'https://docs.browser-use.com/development',
  'https://docs.browser-use.com/customize/system-prompt',
  'https://docs.browser-use.com/customize/actions',
];

// Define the output structure
interface DocumentationLink {
  url: string;
  title: string;
  summary: string;
}

interface DocumentationResult {
  links: DocumentationLink[];
}

// Custom controller for structured output
const controller = new Controller<DocumentationResult>();

// Define the complex task
const task = `
Visit each of the following documentation URLs and create a comprehensive summary:
${urlsToVisit.map((url, index) => `${index + 1}. ${url}`).join('\n')}

For each page:
1. Extract the main title
2. Summarize the key content in 2-3 sentences
3. Note any important code examples or features mentioned

Return a JSON object with the following structure:
{
  "links": [
    {
      "url": "page_url",
      "title": "Page Title", 
      "summary": "Comprehensive summary of the page content"
    }
  ]
}

Guidelines:
- Visit ALL ${urlsToVisit.length} URLs provided
- Stay focused on the documentation domain
- Capture unique information from each page
- Do not visit external links or navigate away from the documentation
`;

// Initial action to start at the documentation home page
const initialActions = [
  { open_tab: { url: 'https://docs.browser-use.com/' } }
];

async function main() {
  try {
    console.log('📚 Starting documentation crawler with memory...');
    console.log(`Will visit ${urlsToVisit.length} documentation pages`);
    
    // Create agent with memory enabled
    const agent = new Agent(task, llm, {
      browser,
      controller,
      initialActions,
      enableMemory: true,
      memoryConfig,
      useVision: false, // Disable vision for text-heavy documentation
      maxActionsPerStep: 3,
      includeAttributes: ['title', 'class', 'id', 'href', 'data-testid'],
      saveConversationPath: './documentation-crawl.txt',
    });

    console.log('🧠 Memory enabled - agent will remember context across steps');
    
    // Run with generous step limit for comprehensive crawling
    const history = await agent.run(100);
    
    console.log('\n📖 Documentation crawling completed!');
    console.log(`Total steps taken: ${history.history.length}`);
    console.log(`Memory events: ${agent.memory?.getMemoryStats().currentMessageCount || 0}`);
    
    // Process and save results
    if (history.isSuccessful()) {
      console.log('✅ All documentation pages processed successfully');
      
      const finalResult = history.finalResult();
      if (finalResult) {
        try {
          const parsed: DocumentationResult = JSON.parse(finalResult);
          console.log(`\n📝 Successfully summarized ${parsed.links.length} pages:`);
          
          parsed.links.forEach((link, index) => {
            console.log(`\n${index + 1}. ${link.title}`);
            console.log(`   URL: ${link.url}`);
            console.log(`   Summary: ${link.summary.substring(0, 100)}...`);
          });
          
          // Save detailed results
          await fs.writeFile(
            './documentation-summary.json', 
            JSON.stringify(parsed, null, 2),
            'utf8'
          );
          
          console.log('\n💾 Detailed summary saved to documentation-summary.json');
          
        } catch (parseError) {
          console.log('⚠️ Could not parse final result as JSON');
          console.log('Raw result:', finalResult);
        }
      }
      
      // Save execution history
      history.saveToFile('./documentation-crawl-history.json');
      console.log('📋 Execution history saved to documentation-crawl-history.json');
      
    } else {
      console.log('❌ Documentation crawling was not completed successfully');
      
      // Show partial results and errors
      const errors = history.errors();
      console.log(`\nEncountered ${errors.filter(e => e).length} errors:`);
      errors.forEach((error, index) => {
        if (error) console.log(`${index + 1}. ${error}`);
      });
    }
    
    // Display memory statistics
    if (agent.memory) {
      const stats = agent.memory.getMemoryStats();
      console.log('\n🧠 Memory Statistics:');
      console.log(`- Agent ID: ${stats.agentId}`);
      console.log(`- Memory interval: ${stats.memoryInterval} steps`);
      console.log(`- Current messages: ${stats.currentMessageCount}`);
      console.log(`- Current tokens: ${stats.currentTokenCount}`);
    }
    
  } catch (error) {
    console.error('❌ Error running documentation crawler:', error);
  } finally {
    console.log('\n🧹 Cleaning up resources...');
    // Note: agent.close() will be called automatically
  }
}

// Graceful shutdown handling
process.on('SIGINT', async () => {
  console.log('\n⏸️ Received interrupt signal...');
  console.log('The agent will complete its current step and then pause.');
  console.log('Memory will be preserved across the interruption.');
});

// Run the example
if (require.main === module) {
  main().catch(console.error);
}

export { main };